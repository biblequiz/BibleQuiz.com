import { EventRegistrationStatus, EventsService } from "types/services/EventsService";

// One request per event per page view, however many components ask.
const pendingRequests = new Map<string, Promise<boolean | null>>();

/**
 * Asks the registration API whether registration for an event is open right now.
 *
 * The event lists and event pages are built from data the registration site syncs to this repo every few hours, so
 * they can still show registration as closed after an organizer opens it or extends its closing date. Components
 * that decide whether to offer registration use this to check the live status in the browser.
 *
 * @param eventId Id for the event.
 *
 * @returns Whether registration is open (including open with restrictions), or null if the status couldn't be
 *          retrieved, in which case the caller keeps the built status.
 */
export function getLiveRegistrationOpen(eventId: string): Promise<boolean | null> {
    let request = pendingRequests.get(eventId);
    if (!request) {
        request = EventsService.getEvent(null, eventId)
            .then(event => isOpenStatus(event.RegistrationStatus))
            .catch(() => null);

        pendingRequests.set(eventId, request);
    }

    return request;
}

/**
 * Determines whether a registration status means registration is open.
 *
 * The API serializes the status as the index of its C# enum (`Open` = 0, `OpenWithRestrictions` = 1), not the name
 * `EventRegistrationStatus` uses here, so both forms are accepted.
 */
function isOpenStatus(status: EventRegistrationStatus | number): boolean {
    switch (status) {
        case 0:
        case 1:
        case EventRegistrationStatus.Open:
        case EventRegistrationStatus.OpenWithRestrictions:
            return true;
        default:
            return false;
    }
}
