import type { EventDivision } from "types/services/EventsService";

/**
 * Formats a division for display as "Label (Abbreviation)", the same form the event summary uses, so
 * directors don't need to repeat the abbreviation in the label to make it visible. Falls back to the
 * label alone when the division has no abbreviation.
 *
 * @param division Division to format.
 */
export function formatDivisionLabel(division: EventDivision): string {
    const abbreviation = division.Abbreviation?.trim();
    return abbreviation
        ? `${division.Label} (${abbreviation})`
        : division.Label;
}
