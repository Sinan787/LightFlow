import type { ChatStore } from "./chats.ts";
import type { Message } from "./language.ts";
import { Board } from "./board.ts";
export class StorageFile {
  warning: Message | "" = "";
  boards = new Map<string, Board>();
  constructor() {
    const names = new Set(["Personal board"]);
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("lightflow:")) names.add(key.slice(10));
      for (const name of names) {
        const raw = localStorage.getItem(this.key(name));
        if (raw === "null") continue;
        this.boards.set(name, raw ? Board.read(raw) : Board.examples());
      }
    } catch {
      this.warning =
        "Some local data is unavailable. Save a file before leaving.";
    }
  }
  key(name: string) {
    return name === "Personal board" ? "board" : "lightflow:" + name;
  }
  remove(name: string) {
    try {
      // Remember deletion of the initial example board across restarts.
      if (name === "Personal board") localStorage.setItem("board", "null");
      else localStorage.removeItem(this.key(name));
      this.boards.delete(name);
    } catch {
      this.warning = "Could not delete the local board.";
    }
  }
  rename(name: string, next: string, board: Board, chats: ChatStore) {
    if (this.boards.has(next)) return false;
    try {
      localStorage.setItem(this.key(next), JSON.stringify(board));
      chats.rename(name, next);
      if (name === "Personal board") localStorage.setItem("board", "null");
      else localStorage.removeItem(this.key(name));
      this.boards.delete(name);
      this.boards.set(next, board);
      return true;
    } catch {
      this.warning = "Could not rename board.";
      return false;
    }
  }
  cache(name: string, board: Board, touch = true) {
    if (touch) board.updated = new Date().toISOString();
    this.boards.set(name, board);
    try {
      localStorage.setItem(this.key(name), JSON.stringify(board));
    } catch {
      this.warning = "Browser storage unavailable. Save a file before leaving.";
    }
  }
  download(name: string, board: Board) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(board, null, 2)], { type: "application/json" }),
    );
    link.download = name + ".lightflow";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
}
