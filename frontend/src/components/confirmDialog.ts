// Promise-based replacement for window.confirm, built on the native <dialog>
export const confirmDialog = (message: string, action = "Delete") =>
  new Promise<boolean>((resolve) => {
    const d = document.createElement("dialog");
    d.className = "m-auto w-[min(90vw,24rem)] rounded-xl p-6 shadow-xl backdrop:bg-black/50";
    d.innerHTML = `<form method="dialog"><p class="text-base font-semibold"></p>
      <div class="mt-6 flex justify-end gap-2">
        <button value="no" class="min-h-11 rounded-lg border border-gray-300 px-4 text-sm">Cancel</button>
        <button value="yes" class="min-h-11 rounded-lg bg-brand px-4 text-sm font-semibold text-white"></button>
      </div></form>`;
    d.querySelector("p")!.textContent = message;
    d.querySelector("button[value=yes]")!.textContent = action;
    d.onclose = () => { resolve(d.returnValue === "yes"); d.remove(); };
    document.body.append(d);
    d.showModal();
  });
