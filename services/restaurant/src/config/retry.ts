import type { Channel, ConsumeMessage } from "amqplib";

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 10_000;

// A retry queue holds a failed message for a while, then RabbitMQ moves it back.
// After MAX_RETRIES it is parked in "<queue>.failed" for manual inspection.
export const assertRetryQueues = async (channel: Channel, queue: string) => {
    await channel.assertQueue(`${queue}.retry`, {
        durable: true,
        messageTtl: RETRY_DELAY_MS,
        deadLetterExchange: "",
        deadLetterRoutingKey: queue,
    });
    await channel.assertQueue(`${queue}.failed`, { durable: true });
};

export const retryOrPark = (channel: Channel, queue: string, msg: ConsumeMessage) => {
    const retries = Number(msg.properties.headers?.["x-retries"] ?? 0);
    const target = retries < MAX_RETRIES ? `${queue}.retry` : `${queue}.failed`;
    channel.sendToQueue(target, msg.content, {
        persistent: true,
        headers: { "x-retries": retries + 1 },
    });
    channel.ack(msg);
};
