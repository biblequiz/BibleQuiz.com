import type { EventDivision } from "types/services/EventsService";

/**
 * Formats a division for display as "Label (Abbreviation)", the same form the event summary uses, so
 * directors don't need to repeat the abbreviation in the label to make it visible. Falls back to the
 * label alone when the division has no abbreviation, or when the label already ends with it (directors
 * added it by hand before the abbreviation was shown, e.g. "Junior (J)").
 *
 * @param division Division to format.
 */
export function formatDivisionLabel(division: EventDivision): string {
    const abbreviation = division.Abbreviation?.trim();
    if (!abbreviation) {
        return division.Label;
    }

    const suffix = `(${abbreviation})`;
    return division.Label.trim().toLowerCase().endsWith(suffix.toLowerCase())
        ? division.Label
        : `${division.Label} ${suffix}`;
}
