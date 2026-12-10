const pad = (n: number) => String(n).padStart(2, "0");

/** "2030-05-06T18:30" in the user's time zone, for `<input type="datetime-local">`. */
export const toLocalInput = (date: Date | null | undefined) => {
  if (!date) return "";
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** "2030-05-06": the user's local calendar day (not the UTC day, which is wrong in the evening west of Greenwich). */
export const localDateInput = (date: Date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
