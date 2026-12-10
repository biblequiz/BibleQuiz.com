import { useOutletContext } from "react-router-dom";
import type { RegistrationProviderContext } from "../RegistrationProvider";
import { useEffect, useMemo, useState } from "react";
import AddressSelector from "../AddressSelector";
import type { Address } from "types/services/models/Address";
import RichTextEditor from "components/RichTextEditor";
import { sharedDirtyWindowState } from "utils/SharedState";
import RegistrationPageForm from "./RegistrationPageForm";
import { EventPublishType } from "types/services/EventsService";
import EventTypeSelectorCards from "./EventTypeSelectorCards";
import { DataTypeHelpers } from "utils/DataTypeHelpers";
import { useCustomValidity } from "utils/useCustomValidity";
import ChurchLookup from "components/ChurchLookup";
import FontAwesomeIcon from "components/FontAwesomeIcon";

interface Props {
}

// The competition types the drop-down offers, in the order it offers them.
const COMPETITION_TYPE_IDS = ["agjbq", "agtbq"];

export interface RegistrationGeneralInfo {
    name: string;
    description: string;
    typeId: string;
    startDate: string;
    endDate: string;
    registrationStartDate: string;
    registrationEndDate: string;
    regionId: string | null;
    districtId: string | null;
    publishType: EventPublishType;
    isOfficial: boolean;
    locationName: string | null;
    locationAddress: Address | null;
}

export default function RegistrationGeneralPage({ }: Props) {
    const {
        auth,
        isNewEvent,
        isSaving,
        context,
        originalEventType,
        setEventTitle,
        setEventType,
        general,
        setGeneral,
        teamsAndQuizzers,
        setTeamsAndQuizzers,
        officialsAndAttendees,
        setOfficialsAndAttendees } = useOutletContext<RegistrationProviderContext>();

    // The types the user can actually run. An admin restricted to a type this drop-down doesn't
    // offer would otherwise be left with no options at all in a required field, so in that case
    // every type stays on offer and the service decides.
    const runnableTypeIds = useMemo(
        () => {
            const allowed = COMPETITION_TYPE_IDS.filter(
                id => auth.userProfile?.allowsAnyCompetitionType(id) ?? false);
            return allowed.length === 0 ? COMPETITION_TYPE_IDS : allowed;
        },
        [auth]);

    const [name, setName] = useState(general?.name || "");
    const [description, setDescription] = useState(general?.description || "");

    // A new event starts on the first type the user can run. Defaulting to an empty id while the
    // drop-down displayed JBQ left a restricted admin with an empty district list and no way out
    // of it: the district list drives which types are offered, and re-selecting the type already
    // on display fires no change event.
    const [typeId, setTypeId] = useState(() => general?.typeId || runnableTypeIds[0]);

    // Only narrowed up front for a new event, so the type of an existing one stays editable
    // exactly as it was until a district or region change recomputes these.
    const [allowJbqEvents, setAllowJbqEvents] = useState<boolean>(
        () => !isNewEvent || runnableTypeIds.includes("agjbq"));
    const [allowTbqEvents, setAllowTbqEvents] = useState<boolean>(
        () => !isNewEvent || runnableTypeIds.includes("agtbq"));

    // Everything a competition type implies. The drop-down only fires its change handler when the
    // value the user picks differs from the one on display, so a defaulted type has to come
    // through here too or the event keeps the defaults of a type it isn't.
    const applyCompetitionType = (newTypeId: string, isUserChange: boolean) => {

        setTypeId(newTypeId);
        setEventType(newTypeId);

        const isJbq = newTypeId === "agjbq";

        setTeamsAndQuizzers({
            ...teamsAndQuizzers,
            minTeamMembers: isJbq ? 1 : 2,
            maxTeamMembers: isJbq ? 8 : 6,
            requireTeamCoaches: isJbq
        });

        setOfficialsAndAttendees({
            ...officialsAndAttendees,
            allowTimekeepers: isJbq
        });

        if (isUserChange) {
            sharedDirtyWindowState.set(true);
        }
    };

    // Apply the defaulted type once, without marking the untouched form dirty.
    useEffect(
        () => {
            if (isNewEvent && !general?.typeId) {
                applyCompetitionType(typeId, false);
            }
        },
        []);
    const [startDate, setStartDate] = useState(general?.startDate || "");
    const [endDate, setEndDate] = useState(general?.endDate || "");
    const [registrationStartDate, setRegistrationStartDate] = useState(general?.registrationStartDate || "");
    const [registrationEndDate, setRegistrationEndDate] = useState(general?.registrationEndDate || "");
    const [regionId, setRegionId] = useState(general?.regionId || null);
    const [districtId, setDistrictId] = useState(general?.districtId || null);
    const [publishType, setPublishType] = useState(general?.publishType || EventPublishType.Regular);
    const [isOfficial, setIsOfficial] = useState(general?.isOfficial || false);
    const [locationName, setLocationName] = useState(general?.locationName || "");
    const [eventLocation, setEventLocation] = useState<Address | null>(general?.locationAddress || null);
    const [locationVersion, setLocationVersion] = useState(0);
    const [showChurchSearch, setShowChurchSearch] = useState(false);

    // These mirror the server's date checks (all but its rule that an event can't span two seasons,
    // which is still only reported after saving) so the problem is shown next to the date at fault,
    // rather than as a message after saving. They follow the current values (not blur), so
    // changing any one date re-checks the others.
    const dateMessages = (() => {
        const eventStart = DataTypeHelpers.parseDateOnly(startDate);
        const eventEnd = DataTypeHelpers.parseDateOnly(endDate);
        const registerStart = DataTypeHelpers.parseDateOnly(registrationStartDate);
        const registerEnd = DataTypeHelpers.parseDateOnly(registrationEndDate);

        const yesterday = new Date(DataTypeHelpers.nowDateOnly.getTime());
        yesterday.setDate(yesterday.getDate() - 1);

        const isPast = (d: Date | null) => isNewEvent && d !== null && d.getTime() < yesterday.getTime();
        const pastMessage = "A new event can't use a date in the past.";

        let eventStartMessage: string | null = null;
        let eventEndMessage: string | null = null;
        let registerStartMessage: string | null = null;
        let registerEndMessage: string | null = null;

        if (isPast(eventStart)) {
            eventStartMessage = pastMessage;
        }

        if (eventStart && eventEnd && eventEnd.getTime() < eventStart.getTime()) {
            eventEndMessage = "The last day of the event can't be before the first day.";
        }
        else if (isPast(eventEnd)) {
            eventEndMessage = pastMessage;
        }
        else if (eventStart && eventEnd && (isNewEvent || eventStart.getFullYear() >= 2025)) {
            const days = Math.round((eventEnd.getTime() - eventStart.getTime()) / 86400000) + 1;
            if (days > 8) {
                eventEndMessage = `An event can last at most 8 days, but this one lasts ${days}.`;
            }
        }

        if (isPast(registerStart)) {
            registerStartMessage = pastMessage;
        }

        if (registerStart && registerEnd && registerEnd.getTime() < registerStart.getTime()) {
            registerEndMessage = "The last day to register can't be before the first day to register.";
        }
        else if (registerEnd && eventStart && registerEnd.getTime() > eventStart.getTime()) {
            registerEndMessage = "Registration must close on or before the first day of the event.";
        }
        else if (isPast(registerEnd)) {
            registerEndMessage = pastMessage;
        }

        return { eventStartMessage, eventEndMessage, registerStartMessage, registerEndMessage };
    })();

    const startDateRef = useCustomValidity<HTMLInputElement>(dateMessages.eventStartMessage);
    const endDateRef = useCustomValidity<HTMLInputElement>(dateMessages.eventEndMessage);
    const registrationStartDateRef = useCustomValidity<HTMLInputElement>(dateMessages.registerStartMessage);
    const registrationEndDateRef = useCustomValidity<HTMLInputElement>(dateMessages.registerEndMessage);

    const isTypeReadOnly = !isNewEvent &&
        ((originalEventType === "agjbq" && !allowJbqEvents) ||
            (originalEventType === "agtbq" && !allowTbqEvents));

    return (
        <RegistrationPageForm
            context={context}
            isSaving={isSaving}
            persistFormToEventInfo={() => {
                setGeneral({
                    ...general,
                    name,
                    description,
                    typeId,
                    startDate,
                    endDate,
                    registrationStartDate,
                    registrationEndDate,
                    regionId: regionId || null,
                    districtId: districtId || null,
                    publishType,
                    isOfficial,
                    locationName,
                    locationAddress: eventLocation
                });
            }}
            nextPageLink={`${context.rootEventUrl}/registration/teamsAndQuizzers`}>

            <h5 className="mb-0">What's the event?</h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-2 mt-0">
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">Name</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <input
                        name="name"
                        type="text"
                        className="input w-full"
                        value={name}
                        maxLength={60}
                        placeholder="Name of your event"
                        onChange={e => {
                            setName(e.target.value);
                            setEventTitle(e.target.value);
                            sharedDirtyWindowState.set(true);
                        }}
                        required
                    />
                </div>
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">Type of Competition</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <select
                        name="type"
                        className="select select-bordered w-full mt-0"
                        value={typeId || "agjbq"}
                        onChange={e => applyCompetitionType(e.target.value, true)}
                        disabled={isTypeReadOnly}
                        required={!isTypeReadOnly}
                    >
                        {/* Always render the current type so the display can't drift from what will be saved. */}
                        {(allowJbqEvents || typeId === "agjbq") && <option value="agjbq">Junior Bible Quiz (JBQ)</option>}
                        {(allowTbqEvents || typeId === "agtbq") && <option value="agtbq">Teen Bible Quiz (TBQ)</option>}
                    </select>
                </div>
            </div>

            <h5 className="mb-0">When is the event?</h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 p-2 mt-0">
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">First Day of Event</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <input
                        ref={startDateRef}
                        name="startDate"
                        type="date"
                        className="input w-full"
                        value={startDate}
                        onChange={e => {
                            setStartDate(e.target.value);
                            sharedDirtyWindowState.set(true);
                        }}
                        onBlur={e => {
                            const now = DataTypeHelpers.nowDateOnly;
                            const newStartDate = e.target.value;
                            const parsedStartDate = DataTypeHelpers.parseDateOnly(newStartDate);
                            if (parsedStartDate && parsedStartDate.getTime() > now.getTime()) {

                                // The end date is assumed to be the first date if missing.
                                if (!DataTypeHelpers.parseDateOnly(endDate)) {
                                    setEndDate(newStartDate);
                                }

                                // The registration start date is assumed to be today if missing.
                                let newRegistrationStart = DataTypeHelpers.parseDateOnly(registrationStartDate);
                                if (null == newRegistrationStart) {
                                    newRegistrationStart = now;
                                    setRegistrationStartDate(DataTypeHelpers.formatDate(now, "yyyy-MM-dd")!);
                                }

                                // The registration end date is assumed to be 5 days before the start of the event if missing.
                                if (null == DataTypeHelpers.parseDateOnly(registrationEndDate)) {

                                    let newRegistrationEnd = new Date(parsedStartDate.getTime());
                                    newRegistrationEnd.setDate(newRegistrationEnd.getDate() - 5);

                                    if (newRegistrationEnd.getTime() < newRegistrationStart.getTime()) {
                                        newRegistrationEnd = newRegistrationStart;
                                    }

                                    setRegistrationEndDate(DataTypeHelpers.formatDate(newRegistrationEnd, "yyyy-MM-dd")!);
                                }
                            }
                        }}
                        required
                    />
                </div>
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">Last Day of Event</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <input
                        ref={endDateRef}
                        name="endDate"
                        type="date"
                        className="input w-full"
                        value={endDate}
                        onChange={e => {
                            setEndDate(e.target.value);
                            sharedDirtyWindowState.set(true);
                        }}
                        required
                    />
                </div>
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">First Day to Register</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <input
                        ref={registrationStartDateRef}
                        name="registrationStartDate"
                        type="date"
                        className="input w-full"
                        value={registrationStartDate}
                        onChange={e => {
                            setRegistrationStartDate(e.target.value);
                            sharedDirtyWindowState.set(true);
                        }}
                        required
                    />
                </div>
                <div className="w-full mt-0">
                    <label className="label">
                        <span className="label-text font-medium">Last Day to Register</span>
                        <span className="label-text-alt text-error">*</span>
                    </label>
                    <input
                        ref={registrationEndDateRef}
                        name="registrationEndDate"
                        type="date"
                        className="input w-full"
                        value={registrationEndDate}
                        onChange={e => {
                            setRegistrationEndDate(e.target.value);
                            sharedDirtyWindowState.set(true);
                        }}
                        required
                    />
                </div>
            </div>

            <h5 className="mb-0">Where is the event?</h5>
            <div className="px-2 mt-0">
                {!showChurchSearch && (
                    <button
                        type="button"
                        className="btn btn-sm btn-primary mt-0"
                        onClick={() => setShowChurchSearch(true)}
                    >
                        <FontAwesomeIcon icon="fas faMagnifyingGlass" classNames={["mr-1"]} />
                        Use a church's address
                    </button>)}
                {showChurchSearch && (
                    // This page is a form, so Enter in the search box would otherwise also save the event.
                    // Only text boxes are guarded: Enter on a button is its click.
                    <div
                        className="mt-0 p-2 border border-base-300 rounded-lg"
                        onKeyDown={e => {
                            if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
                                e.preventDefault();
                            }
                        }}
                    >
                        <ChurchLookup
                            regionId={regionId ?? undefined}
                            districtId={districtId ?? undefined}
                            subtitle={
                                `${districtId ? "Searches churches in the event's district. " : regionId ? "Searches churches in the event's region. " : ""}` +
                                "Fills in the location's name and address from the church you select."}
                            onSelect={(_selected, info) => {
                                setLocationName(info.Name);
                                // A church with no address keeps the one already entered, rather than erasing it.
                                if (info.PhysicalAddress) {
                                    setEventLocation({ ...info.PhysicalAddress });
                                }

                                setLocationVersion(v => v + 1);
                                setShowChurchSearch(false);
                                sharedDirtyWindowState.set(true);
                            }}
                        />
                        <button
                            type="button"
                            className="btn btn-sm btn-ghost mt-2"
                            onClick={() => setShowChurchSearch(false)}
                        >
                            Cancel
                        </button>
                    </div>)}
            </div>
            <AddressSelector
                // AddressSelector copies its values when it mounts, so a new key shows a church's address.
                key={`location-${locationVersion}`}
                id="location"
                label="Name of event's location"
                name={locationName}
                setName={n => {
                    setLocationName(n);
                    sharedDirtyWindowState.set(true);
                }}
                address={eventLocation || undefined}
                setAddress={a => {
                    setEventLocation(a);
                    sharedDirtyWindowState.set(true);
                }}
                nameRequired
            />

            <h5 className="mb-2">What type of event?</h5>
            <EventTypeSelectorCards
                isNewEvent={isNewEvent}
                type={typeId}
                regionId={regionId}
                setRegionId={newRegionId => {
                    const profile = auth.userProfile;
                    if (newRegionId) {
                        setAllowJbqEvents(profile?.hasRegionPermission(newRegionId, "agjbq") ?? false);
                        setAllowTbqEvents(profile?.hasRegionPermission(newRegionId, "agtbq") ?? false);
                    } else {
                        setAllowJbqEvents(profile?.hasOrganizationPermission("agjbq") ?? false);
                        setAllowTbqEvents(profile?.hasOrganizationPermission("agtbq") ?? false);
                    }

                    setRegionId(newRegionId);
                }}
                districtId={districtId}
                setDistrictId={(newDistrictId, newRegionId) => {
                    const profile = auth.userProfile;
                    if (newDistrictId) {
                        setAllowJbqEvents(profile?.hasDistrictPermission(newDistrictId, newRegionId!, "agjbq") ?? false);
                        setAllowTbqEvents(profile?.hasDistrictPermission(newDistrictId, newRegionId!, "agtbq") ?? false);
                    } else {
                        setAllowJbqEvents(profile?.hasOrganizationPermission("agjbq") ?? false);
                        setAllowTbqEvents(profile?.hasOrganizationPermission("agtbq") ?? false);
                    }

                    setDistrictId(newDistrictId);
                }}
                publishType={publishType}
                setPublishType={setPublishType}
                setIsOfficial={setIsOfficial}
            />

            <h5 className="mb-0">Additional Details</h5>
            <RichTextEditor
                text={description}
                setText={t => {
                    setDescription(t);
                    sharedDirtyWindowState.set(true);
                }}
            />
        </RegistrationPageForm>);
}