import { useEffect, useState } from "react";
import FontAwesomeIcon from "../FontAwesomeIcon";
import { useStore } from "@nanostores/react";
import { sharedEventScoringReportState } from "utils/SharedState";
import { DataTypeHelpers } from "utils/DataTypeHelpers";
import { getLiveRegistrationOpen } from "utils/LiveRegistrationStatus";
import { getRegistrationPath } from "utils/RegistrationLinks";

interface Props {
    eventId: string;

    /**
     * Last day of the event (from the built data). No registration is offered after it.
     */
    endDate: string | null;

    /**
     * Last day of registration (from the built data), or null if it was closed when the data was built. Used only
     * if the live status can't be retrieved.
     */
    registrationEndDate: string | null;
}

/**
 * Offers registration on an event's page while registration is open.
 *
 * The page is built from data synced every few hours, and is not rebuilt as days pass, so whether registration is
 * open is decided here in the browser: from the API's live status, or from the built closing date if the API can't
 * be reached.
 */
export default function EventRegistrationBanner({ eventId, endDate, registrationEndDate }: Props) {

    const reportState = useStore(sharedEventScoringReportState);

    const today: Date = new Date();
    today.setHours(0, 0, 0, 0);

    const eventEndDate = DataTypeHelpers.parseDateOnly(endDate);
    const hasEventEnded = !!eventEndDate && eventEndDate < today;

    const builtRegistrationEndDate = DataTypeHelpers.parseDateOnly(registrationEndDate);
    // Registration stays open through the end of the closing day.
    const isOpenWhenBuilt = !!builtRegistrationEndDate && builtRegistrationEndDate >= today;

    const [liveRegistrationOpen, setLiveRegistrationOpen] = useState<boolean | null>(null);
    useEffect(() => {
        if (hasEventEnded) {
            return;
        }

        let isCurrent = true;
        getLiveRegistrationOpen(eventId).then(isOpen => {
            if (isCurrent) {
                setLiveRegistrationOpen(isOpen);
            }
        });

        return () => { isCurrent = false; };
    }, [eventId, hasEventEnded]);

    const isRegistrationOpen = !hasEventEnded && (liveRegistrationOpen ?? isOpenWhenBuilt);
    if (!reportState || !isRegistrationOpen) {
        return null;
    }

    return (
        <div role="alert" className="alert alert-info alert-outline mb-4">
            <div className="text-base-content">
                <p className="mb-2">
                    You can still register for this event by clicking the Register button below.
                </p>
                <a
                    className="btn btn-secondary btn-sm"
                    href={getRegistrationPath(eventId)}
                    target="_blank">
                    <FontAwesomeIcon icon="fas faPenToSquare" />&nbsp;Register for this Event
                </a>
            </div>
        </div>);
};
