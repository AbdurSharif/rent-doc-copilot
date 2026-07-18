import { CHALLENGE } from "@/config/challenge";
import { differenceInCalendarDays, parseISO, isValid } from "date-fns";

export type CurrentnessStatus = "current" | "expired" | "uncertain";

export function checkCurrentness(dateStr: string | null | undefined): CurrentnessStatus {
  if (!dateStr) return "uncertain";
  const d = parseISO(dateStr);
  if (!isValid(d)) return "uncertain";
  const challenge = parseISO(CHALLENGE.challengeDate);
  const days = differenceInCalendarDays(challenge, d);
  if (days < 0) return "uncertain";
  return days <= CHALLENGE.documentCurrentnessDays ? "current" : "expired";
}
