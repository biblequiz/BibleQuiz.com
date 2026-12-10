import { useEffect, useRef, useState } from "react";
import FontAwesomeIcon from "components/FontAwesomeIcon";
import PersonDialog from "components/PersonDialog";
import PersonLookup from "components/PersonLookup";
import { Person, PersonParentType, PersonRole } from "types/services/PeopleService";
import {
    EventFieldControlType,
    EventFieldScopes,
    RequiredPersonFields,
    type EventInfo,
} from "types/services/EventsService";
import {
    IdRolePair,
    OfficialRole,
    RegistrationOfficial,
    RegistrationPerson,
} from "types/services/RegistrationService";
import type { Church } from "types/services/ChurchesService";
import RegistrationFieldsGrid from "./RegistrationFieldsGrid";
import { useModalDialog } from "hooks/useModalDialog";
import { DataTypeHelpers } from "utils/DataTypeHelpers";
import { formatDivisionLabel } from "utils/DivisionLabels";

interface Props {
    /** Title for the dialog (e.g. "Add Quizzer"). */
    title: string;

    /** Event the person is being registered for. */
    event: EventInfo;

    /** Church the person belongs to (their parent for lookups). */
    church: Church;

    /**
     * Existing registration person being edited. If null, the dialog is
     * in "add new" mode.
     */
    existingPerson: RegistrationPerson | null;

    /** Role being added/edited. */
    role: PersonRole;

    /**
     * Person/role keys (`IdRolePair.generateKey`) that are already used in this registration, so
     * duplicates can be flagged. Each maps to the names of the other teams the person is already on
     * (e.g. "B1 and C2"), or null if they're already on the team being edited, so the error can say
     * where to remove them.
     */
    existingPeople: Map<string, string | null>;

    /** Whether the dialog should disable all editing controls. */
    readOnly?: boolean;

    /**
     * Handler invoked when the dialog is closed.
     *
     * @param result The saved person if the user saved, "delete" if the
     *   user removed the person, or null if the dialog was cancelled.
     */
    onClose: (result: RegistrationPerson | "delete" | null) => void;

    /**
     * Optional handler that saves the person (or "delete" to remove them) before the dialog closes.
     * If it throws, the dialog stays open and shows the error's (HTML) message.
     */
    onSave?: (result: RegistrationPerson | "delete") => Promise<void>;
}

/** Returns the EventFieldScope to use for the supplied role. */
function getScopeForRole(role: PersonRole): EventFieldScopes {
    switch (role) {
        case PersonRole.Quizzer:
            return EventFieldScopes.Quizzer;
        case PersonRole.QuizzerWithoutTeam:
            return EventFieldScopes.QuizzerWithoutTeam;
        case PersonRole.Coach:
            return EventFieldScopes.Coach;
        case PersonRole.Official:
            return EventFieldScopes.Official;
        case PersonRole.Attendee:
            return EventFieldScopes.Attendee;
        default:
            return EventFieldScopes.None;
    }
}

/**
 * Returns the labels for the required fields the person is missing. This mirrors the
 * server's check, which otherwise only rejects the person when the whole registration is saved.
 */
function getMissingRequiredFields(person: Person, requiredFields: RequiredPersonFields): string[] {
    const isRequired = (field: RequiredPersonFields) => DataTypeHelpers.hasEnumFlag(requiredFields, field);
    const isBlank = (value: string | null | undefined) => null === DataTypeHelpers.trimToNull(value);

    const missingFields: string[] = [];
    if (isRequired(RequiredPersonFields.DateOfBirth) && isBlank(person.DateOfBirth)) {
        missingFields.push("Birthdate");
    }

    if (isRequired(RequiredPersonFields.Email) && isBlank(person.Email)) {
        missingFields.push("E-mail Address");
    }

    if (isRequired(RequiredPersonFields.PhoneNumber) && isBlank(person.PhoneNumber)) {
        missingFields.push("Phone Number");
    }

    const address = person.PhysicalAddress;
    if (isRequired(RequiredPersonFields.Address) &&
        (!address || isBlank(address.StreetAddress) || isBlank(address.City) || isBlank(address.State) || null == address.ZipCode)) {
        missingFields.push("Address");
    }

    return missingFields;
}

/**
 * Dialog for adding or editing a single person (quizzer, coach, individual,
 * official, or attendee) within a registration.
 */
export default function RegistrationPersonDialog({
    title,
    event,
    church,
    existingPerson,
    role,
    existingPeople,
    readOnly = false,
    onClose,
    onSave,
}: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);

    const [linkedPerson, setLinkedPerson] = useState<Person | null>(
        existingPerson?.Person ?? null);
    const [personId, setPersonId] = useState<string | null>(
        existingPerson?.PersonId ?? null);
    const [fieldValues, setFieldValues] = useState<Record<string, string | null>>(
        existingPerson?.Fields ? { ...existingPerson.Fields } : {});

    // Official-specific state.
    const [rolePreferences, setRolePreferences] = useState<OfficialRole[]>(() => {
        if (role === PersonRole.Official && existingPerson) {
            return (existingPerson as RegistrationOfficial).RolePreferences ?? [];
        }
        return [];
    });
    const [divisionId, setDivisionId] = useState<string | null>(() => {
        if (role === PersonRole.Official && existingPerson) {
            return (existingPerson as RegistrationOfficial).DivisionId ?? null;
        }
        return null;
    });

    // When adding, the search is shown in this dialog straight away. Once a person is picked it's
    // hidden, and "Change person" shows it again.
    const [isShowingLookup, setIsShowingLookup] = useState<boolean>(!existingPerson && !readOnly);
    const [isAddingNewPerson, setIsAddingNewPerson] = useState<boolean>(false);
    const [isEditingRequiredDetails, setIsEditingRequiredDetails] = useState<boolean>(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [saveErrorHtml, setSaveErrorHtml] = useState<string | null>(null);
    const validationErrorRef = useRef<HTMLDivElement>(null);
    const [errorScrollCount, setErrorScrollCount] = useState<number>(0);

    // The error is at the top of the dialog, which can be scrolled out of view when a person is
    // picked further down in the search results (e.g. a duplicate), so bring it into view. The
    // count changes on every duplicate pick, even when the message is the same as before.
    useEffect(() => {
        if (validationError) {
            validationErrorRef.current?.scrollIntoView({ block: "nearest" });
        }
    }, [validationError, errorScrollCount]);

    // Promote to the browser's top layer so this dialog (and its nested person dialogs)
    // stack above Starlight's header/sidebar and any parent dialog. The dialog can be
    // Escape-closed unless a nested dialog (the search's "New" person, or Edit Required
    // Details) is up, so that one closes first. While the search is changing a linked
    // person, Escape puts the search away (as "Keep" does) instead of closing.
    useModalDialog(
        dialogRef,
        isShowingLookup && linkedPerson
            ? () => {
                setIsShowingLookup(false);
                setValidationError(null);
            }
            : () => onClose(null),
        isAddingNewPerson || isEditingRequiredDetails || isSaving);

    /** Saves the result (if there's a save handler) and closes the dialog once it succeeds. */
    const complete = async (result: RegistrationPerson | "delete"): Promise<void> => {
        if (!onSave) {
            onClose(result);
            return;
        }

        setIsSaving(true);
        setSaveErrorHtml(null);
        try {
            await onSave(result);
        }
        catch (error) {
            setSaveErrorHtml((error as Error)?.message || "An error occurred while saving the registration.");
            setIsSaving(false);
            return;
        }

        onClose(result);
    };

    const scope = getScopeForRole(role);
    const roleLabel = role === PersonRole.QuizzerWithoutTeam
        ? "Quizzer (No Team)"
        : PersonRole[role];
    // An e-mail address is never required for officials (the server ignores it too), even if the event has it stored.
    const eventRequiredFields = event.RequiredRoleFields?.[PersonRole[role]] ?? RequiredPersonFields.None;
    const requiredFields = role === PersonRole.Official
        ? eventRequiredFields & ~RequiredPersonFields.Email
        : eventRequiredFields;

    /**
     * Opens the required details editor when the person is missing a field the event requires, so it's
     * caught here instead of failing the whole registration when it's saved.
     *
     * @returns true if the person has all of the required fields.
     */
    const ensureRequiredDetails = (person: Person): boolean => {
        const missingFields = getMissingRequiredFields(person, requiredFields);
        if (missingFields.length === 0) {
            return true;
        }

        setValidationError(
            `${person.FirstName} ${person.LastName} is missing information this event requires (${missingFields.join(", ")}). ` +
            "Please add it before saving.");
        setIsEditingRequiredDetails(true);
        return false;
    };

    /**
     * Returns the error to show if the person is already used in this registration, or null if they aren't.
     *
     * @param candidatePersonId Id of the person being added.
     * @param name Name to use in the message.
     */
    const getDuplicateError = (candidatePersonId: string | null, name: string): string | null => {
        if (!candidatePersonId) {
            return null;
        }

        // It's not a duplicate if it's the person already being edited.
        if (existingPerson?.PersonId === candidatePersonId) {
            return null;
        }

        const location = existingPeople.get(IdRolePair.generateKey(candidatePersonId, role));
        if (location === undefined) {
            return null;
        }

        return location === null
            ? `${name} is already on this team.`
            : `${name} is already registered as a ${roleLabel} on ${location}. Remove them from there first.`;
    };

    const handleSelectExistingPerson = (selected: Person): void => {
        // A duplicate leaves the search open so another person can be picked.
        const duplicateError = getDuplicateError(selected.Id ?? null, `${selected.FirstName} ${selected.LastName}`.trim());
        if (duplicateError) {
            setValidationError(duplicateError);
            setErrorScrollCount(count => count + 1);
            return;
        }

        setIsShowingLookup(false);

        const gradeFields = (event.Fields ?? []).filter(field =>
            field.ControlType === EventFieldControlType.GradeList &&
            DataTypeHelpers.hasEnumFlag(field.Scopes, scope));

        setLinkedPerson(selected);
        setPersonId(selected.Id ?? null);
        if (gradeFields.length > 0) {
            setFieldValues(currentValues => {
                const updatedValues = { ...currentValues };
                gradeFields.forEach(field => {
                    const fieldId = field.Id ?? `field-${field.Label}`;
                    const minGrade = Math.max(field.MinNumberValue ?? 0, 0);
                    const maxGrade = Math.min(field.MaxNumberValue ?? 13, 13);
                    if (selected.CurrentGrade === null ||
                        selected.CurrentGrade < minGrade ||
                        selected.CurrentGrade > maxGrade) {
                        delete updatedValues[fieldId];
                    }
                    else {
                        updatedValues[fieldId] = selected.CurrentGrade.toString();
                    }
                });
                return updatedValues;
            });
        }
        setValidationError(null);
        ensureRequiredDetails(selected);
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
        event.preventDefault();
        event.stopPropagation();

        if (!personId || !linkedPerson) {
            setValidationError("Please select a person before saving.");
            return;
        }

        const duplicateError = getDuplicateError(personId, "This person");
        if (duplicateError) {
            setValidationError(duplicateError);
            return;
        }

        if (!ensureRequiredDetails(linkedPerson)) {
            return;
        }

        // Build the registration person object.
        let registrationPerson: RegistrationPerson;

        if (role === PersonRole.Official) {
            const official = new RegistrationOfficial();
            official.RolePreferences = rolePreferences;
            official.DivisionId = divisionId;
            registrationPerson = official;
        }
        else {
            registrationPerson = new RegistrationPerson();
        }

        registrationPerson.Id = existingPerson?.Id ?? null;
        registrationPerson.PersonId = personId;
        registrationPerson.Role = role;
        registrationPerson.Fields = fieldValues;

        // Stash the resolved Person on the model so the caller can display it
        // without having to re-fetch. `Person` is declared `readonly` on the
        // server-facing model, but we set it here for client-side rendering.
        (registrationPerson as { Person: Person }).Person = linkedPerson;

        void complete(registrationPerson);
    };

    const linkedPersonDisplay = linkedPerson
        ? `${linkedPerson.FirstName} ${linkedPerson.LastName}`.trim()
        : "";

    const officialRoleOptions: OfficialRole[] = [
        OfficialRole.Quizmaster,
        OfficialRole.Judge,
        OfficialRole.Scorekeeper,
        OfficialRole.Timekeeper,
    ];

    return (
        <>
            <dialog ref={dialogRef} className="modal">
                <div className="modal-box bq-sheet w-11/12 max-w-full md:w-3/4 lg:w-1/2">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                        <FontAwesomeIcon icon="fas faUser" />
                        <span>{title}</span>
                        <span className="badge badge-info">{roleLabel}</span>
                    </h3>
                    <button
                        type="button"
                        className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2"
                        aria-label="Close"
                        disabled={isSaving}
                        onClick={() => onClose(null)}>
                        ✕
                    </button>

                    {validationError && (
                        <div ref={validationErrorRef} role="alert" className="alert alert-error mt-2 mb-2 w-full">
                            <FontAwesomeIcon icon="fas faCircleExclamation" />
                            <div>
                                <b>Error: </b> {validationError}
                            </div>
                        </div>)}

                    {saveErrorHtml && (
                        <div role="alert" className="alert alert-error mt-2 mb-2 w-full">
                            <FontAwesomeIcon icon="fas faCircleExclamation" />
                            <div>
                                <b>Unable to save: </b>
                                {/* The server HTML-encodes the values in its messages. */}
                                <span dangerouslySetInnerHTML={{ __html: saveErrorHtml }} />
                            </div>
                        </div>)}

                    {/* The person is picked outside the form, so pressing Enter in the search doesn't submit it. */}
                    <div className="w-full mt-0">
                        <label className="label mb-0">
                            <span className="label-text font-medium text-sm">Person</span>
                            <span className="label-text-alt text-error">*</span>
                        </label>
                        {isShowingLookup && (
                            <PersonLookup
                                parentType={PersonParentType.Church}
                                parentId={church.Id ?? undefined}
                                eventId={event.Id ?? undefined}
                                allowParentChange={!event.IsOfficial}
                                newParentRegionId={event.RegionId ?? undefined}
                                newParentDistrictId={event.DistrictId ?? undefined}
                                newEntityLabel={roleLabel}
                                requiredFields={requiredFields}
                                hideOptionalFieldsOnPersonPage={true}
                                currentParent={church}
                                onSelect={handleSelectExistingPerson}
                                onStatusChange={(_, isAddingPerson) => setIsAddingNewPerson(isAddingPerson)}
                                actions={linkedPerson && (
                                    <button
                                        type="button"
                                        className="btn btn-outline mt-0"
                                        onClick={() => {
                                            setIsShowingLookup(false);
                                            setValidationError(null);
                                        }}>
                                        Keep {linkedPersonDisplay}
                                    </button>)} />)}
                        {!isShowingLookup && (
                            <>
                                <div className="join w-full mt-0 mb-0">
                                    <input
                                        type="text"
                                        className="input input-bordered join-item w-full"
                                        value={linkedPersonDisplay}
                                        placeholder="No person selected"
                                        readOnly
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-info join-item mt-0"
                                        onClick={() => setIsShowingLookup(true)}
                                        disabled={readOnly || isSaving}>
                                        <FontAwesomeIcon icon="fas faMagnifyingGlass" />
                                        {linkedPerson ? "Change person" : "Find Person"}
                                    </button>
                                </div>
                                {linkedPerson?.Email && (
                                    <p className="text-sm text-base-content/70 mt-1">
                                        <FontAwesomeIcon icon="fas faEnvelope" /> {linkedPerson.Email}
                                    </p>)}
                                {linkedPerson && !readOnly && (
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-sm mt-2"
                                        onClick={() => setIsEditingRequiredDetails(true)}>
                                        <FontAwesomeIcon icon="fas faPen" />
                                        Edit Required Details (e.g., Name, DOB, etc.)
                                    </button>)}
                            </>)}
                    </div>

                    <form onSubmit={handleSubmit}>
                        {role === PersonRole.Official && (
                            <>
                                <div className="w-full mt-2">
                                    <label className="label mb-0">
                                        <span className="label-text font-medium text-sm">Role Preferences</span>
                                    </label>
                                    <p className="text-xs text-base-content/60 mt-0 mb-1">
                                        Select all roles this person is willing to fill.
                                    </p>
                                    <div className="flex flex-wrap gap-3">
                                        {officialRoleOptions.map(officialRole => {
                                            const isChecked = rolePreferences.includes(officialRole);
                                            return (
                                                <label key={`role-${officialRole}`} className="label cursor-pointer gap-2 mt-0">
                                                    <input
                                                        type="checkbox"
                                                        className="checkbox checkbox-info checkbox-sm"
                                                        checked={isChecked}
                                                        disabled={readOnly}
                                                        onChange={e => {
                                                            if (e.target.checked) {
                                                                setRolePreferences(prev => [...prev, officialRole]);
                                                            }
                                                            else {
                                                                setRolePreferences(prev => prev.filter(p => p !== officialRole));
                                                            }
                                                        }}
                                                    />
                                                    <span>{OfficialRole[officialRole]}</span>
                                                </label>);
                                        })}
                                    </div>
                                </div>

                                {event.Divisions && event.Divisions.length > 0 && (
                                    <div className="w-full mt-2">
                                        <label className="label mb-0">
                                            <span className="label-text font-medium text-sm">Preferred Division</span>
                                        </label>
                                        <select
                                            className="select select-bordered w-full mt-0"
                                            value={divisionId ?? ""}
                                            disabled={readOnly}
                                            onChange={e => {
                                                setDivisionId(DataTypeHelpers.isNullOrEmpty(e.target.value)
                                                    ? null
                                                    : e.target.value);
                                            }}>
                                            <option value="">No preference</option>
                                            {event.Divisions.map(division => (
                                                <option key={`division-${division.Id}`} value={division.Id ?? ""}>
                                                    {formatDivisionLabel(division)}
                                                </option>))}
                                        </select>
                                    </div>)}
                            </>)}

                        <RegistrationFieldsGrid
                            fields={event.Fields ?? []}
                            scope={scope}
                            values={fieldValues}
                            onChange={setFieldValues}
                            isEventOwner={event.IsOwner}
                            controlNamePrefix={`person-${personId ?? "new"}-`}
                            disabled={readOnly}
                        />

                        <div className="bq-sheet-footer mt-4 flex flex-wrap gap-2 justify-end">
                            {existingPerson && !readOnly && (
                                <button
                                    type="button"
                                    className="btn btn-error mr-auto mt-0"
                                    disabled={isSaving}
                                    onClick={() => void complete("delete")}>
                                    <FontAwesomeIcon icon="fas faTrash" />
                                    Remove
                                </button>)}
                            <button
                                type="submit"
                                className="btn btn-primary mt-0"
                                disabled={readOnly || isSaving}>
                                {isSaving
                                    ? <span className="loading loading-spinner loading-xs"></span>
                                    : <FontAwesomeIcon icon="fas faCheck" />}
                                Done
                            </button>
                            <button
                                type="button"
                                className="btn btn-outline mt-0"
                                disabled={isSaving}
                                onClick={() => onClose(null)}>
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            </dialog>

            {isEditingRequiredDetails && linkedPerson && (
                <PersonDialog
                    title="Edit Required Details"
                    existingPerson={linkedPerson}
                    parentType={PersonParentType.Church}
                    parentId={church.Id}
                    eventId={event.Id}
                    requiredFields={requiredFields}
                    hideOptionalFields={true}
                    currentChurch={church}
                    onClose={(person) => {
                        setIsEditingRequiredDetails(false);
                        if (person) {
                            setLinkedPerson(person);
                            setPersonId(person.Id ?? null);
                            if (getMissingRequiredFields(person, requiredFields).length === 0) {
                                setValidationError(null);
                            }
                        }
                    }}
                />)}
        </>);
}