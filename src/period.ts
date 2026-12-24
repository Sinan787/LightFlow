export type Scale = "Day" | "Week" | "Month";

/** Calendar arithmetic at local noon avoids DST gaps and UTC date shifts. */
export class Period {
  readonly scale: Scale;
  readonly first: string;
  readonly last: string;
  readonly days: string[] = [];
  constructor(anchor: string, scale: Scale) {
    this.scale = scale;
    const date = new Date(anchor + "T12:00:00");
    if (scale === "Week")
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    if (scale === "Month") date.setDate(1);
    const month = date.getMonth();
    do {
      if (date.getFullYear() >= 1 && date.getFullYear() <= 9999)
        this.days.push(Period.iso(date));
      date.setDate(date.getDate() + 1);
    } while (
      scale === "Month"
        ? date.getMonth() === month
        : scale === "Week" && date.getDay() !== 1
    );
    this.first = this.days[0];
    this.last = this.days[this.days.length - 1];
  }
  static iso(date: Date) {
    return (
      String(date.getFullYear()).padStart(4, "0") +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0")
    );
  }
  // ISO weeks belong to the year of their Thursday.
  get weekNumber() {
    const thursday = new Date(this.first + "T12:00:00Z");
    thursday.setUTCDate(thursday.getUTCDate() + 3);
    const january = new Date(thursday);
    january.setUTCMonth(0, 1);
    return 1 + Math.floor((thursday.getTime() - january.getTime()) / 604800000);
  }
  consecutive(count: number) {
    const periods: Period[] = [this];
    while (periods.length < count) {
      const last = periods[periods.length - 1];
      if (last.last === "9999-12-31") break;
      periods.push(new Period(last.shift(1), this.scale));
    }
    return periods;
  }
  shift(direction: number) {
    const date = new Date(
      (direction < 0 ? this.first : this.last) + "T12:00:00",
    );
    date.setDate(date.getDate() + direction);
    return Period.iso(date);
  }
  contains(day: string) {
    return day >= this.first && day <= this.last;
  }
}
