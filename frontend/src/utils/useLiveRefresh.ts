import { useEffect, useRef } from "react";
import { useSocket } from "../context/SocketContext";

const POLL_MS = 15_000;

/**
 * Calls refresh on the given socket events, after a (re)connect, and every 15s
 * while the tab is visible, so a missed event never leaves a screen stuck.
 */
export const useLiveRefresh = (refresh: () => void, events: string[], poll = true) => {
    const { socket } = useSocket();
    const latest = useRef(refresh);
    useEffect(() => {
        latest.current = refresh;
    });

    const eventList = events.join(",");
    useEffect(() => {
        if (!socket) return;
        const run = () => latest.current();
        const names = ["connect", ...eventList.split(",")];
        names.forEach((name) => socket.on(name, run));
        return () => {
            names.forEach((name) => socket.off(name, run));
        };
    }, [socket, eventList]);

    useEffect(() => {
        if (!poll) return;
        const interval = setInterval(() => {
            if (document.visibilityState === "visible") latest.current();
        }, POLL_MS);
        return () => clearInterval(interval);
    }, [poll]);
};
