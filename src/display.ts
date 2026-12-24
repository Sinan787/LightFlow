export const profiles = {
  standard: "Standard",
  deuteranopia: "Deuteranopia",
  protanopia: "Protanopia",
  tritanopia: "Tritanopia",
  contrast: "High contrast",
} as const;
export const sizes = [100, 115, 130, 150, 175, 200];

class DisplayPreferences {
  profile = "standard";
  size = 100;

  constructor() {
    try {
      const profile = localStorage.getItem("colorProfile") || "";
      const size = Number(localStorage.getItem("fontSize"));
      if (Object.hasOwn(profiles, profile)) this.profile = profile;
      if (sizes.includes(size)) this.size = size;
    } catch {}
    this.apply();
  }

  private apply() {
    const root = document.documentElement;
    root.dataset.profile = this.profile;
    root.style.fontSize = this.size + "%";
    root.classList.toggle("enlarged", this.size > 100);
  }

  save(profile: string, size: number) {
    if (!Object.hasOwn(profiles, profile) || !sizes.includes(size)) return;
    this.profile = profile;
    this.size = size;
    this.apply();
    try {
      localStorage.setItem("colorProfile", profile);
      localStorage.setItem("fontSize", String(size));
    } catch {}
  }
}
export const display = new DisplayPreferences();
