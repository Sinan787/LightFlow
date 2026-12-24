const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("lightflowAgent", {
  run: (name, prompt, files) =>
    ipcRenderer.invoke("agent:run", name, prompt, files),
  cancel: () => ipcRenderer.send("agent:cancel"),
});
