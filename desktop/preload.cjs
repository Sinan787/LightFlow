const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("lightflowAgent", {
  run: (name, prompt, files) =>
    ipcRenderer.invoke("agent:run", name, prompt, files),
  cancel: () => ipcRenderer.send("agent:cancel"),
});
contextBridge.exposeInMainWorld("compatibleAPI", {
  request: (id, base, key, body) =>
    ipcRenderer.invoke("compatible:request", id, base, key, body),
  cancel: (id) => ipcRenderer.send("compatible:cancel", id),
});
