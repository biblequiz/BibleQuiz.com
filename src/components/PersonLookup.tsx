import { useEffect, useState, type ReactNode } from "react";
import { Church } from 'types/services/ChurchesService';
import FontAwesomeIcon from './FontAwesomeIcon';
import { AuthManager } from 'types/AuthManager';
import { PeopleService, Person, PersonParentType } from "types/services/PeopleService";
import { RequiredPersonFields } from "types/services/EventsService";
import { DataTypeHelpers } from "utils/DataTypeHelpers";
import PersonCard from "./PersonCard";
import Pagination from "./Pagination";
import PersonDialog from "./PersonDialog";
import ChurchLookup, { ChurchSearchTips } from "./ChurchLookup";

export interface PersonLookupProps {

    /**
     * Description shown above the search.
     */
    description?: string,

    /**
     * Type of the parent entity.
     */
    parentType?: PersonParentType;

    /**
     * Id for the parent entity.
     */
    parentId?: string;

    /**
     * Optional Id to use when looking up people for an event in order to infer permissions.
     */
    eventId?: string;

    /**
     * List of ids for people that shouldn't be returned.
     */
    excludeIds?: Set<string>;

    /**
     * Hides excluded people instead of showing them as disabled.
     */
    hideExcluded?: boolean;

    /**
     * Indicates a permission scope that should be excluded.
     */
    excludeWithScope?: boolean;

    /**
     * Indicates whether the parent can be changed.
     */
    allowParentChange?: boolean;

    /**
     * Region ID to use when filtering new parent selection.
     */
    newParentRegionId?: string;

    /**
     * District ID to use when filtering new parent selection.
     */
    newParentDistrictId?: string;

    /**
     * Label for the new entity. If this is null, it is assumed that a new object cannot be added.
     */
    newEntityLabel?: string;

    /**
     * Parent being used for selection.
     */
    currentParent?: Church;

    /**
     * Exclude the people who don't have an e-mail address.
     */
    excludePeopleWithoutEmail?: boolean;

    /**
     * List of additional required fields for people.
     */
    requiredFields?: RequiredPersonFields;

    /**
     * Hides optional fields on the person page.
     */
    hideOptionalFieldsOnPersonPage?: boolean;

    /**
     * Value indicating whether only users should be included.
     */
    includeOnlyUsers?: boolean;

    /*
     * Value indicating whether users from all regions and districts should be included.
     */
    includeAllUsers?: boolean;
}

interface Props extends PersonLookupProps {

    /**
     * Selection handler when a person is picked from the results or added with "New".
     *
     * @param person Selected person.
     */
    onSelect: (person: Person) => void,

    /**
     * When true, the panel stays disabled ("Selecting person ...") after a person is picked, because the
     * caller is about to close it (e.g. PersonLookupDialog). When false, the panel is ready for another
     * search after the pick, so the caller can reject the person (e.g. a duplicate) and let the user
     * pick again.
     */
    lockOnSelect?: boolean;

    /**
     * Called when the panel becomes busy or idle, and when its nested "New" person dialog opens or
     * closes. The caller uses it to disable its own buttons and its Escape handling, so a nested dialog
     * is closed by Escape before the one that contains this panel.
     *
     * @param isBusy Whether the panel is loading, selecting or adding a person.
     * @param isAddingPerson Whether the nested "New" person dialog is open.
     */
    onStatusChange?: (isBusy: boolean, isAddingPerson: boolean) => void;

    /**
     * Extra buttons shown after the "New" button (e.g. a dialog's Close button).
     */
    actions?: ReactNode;
}

/**
 * Searches for a person (optional church filter, Name search, result cards, paging and "New") and reports
 * the one that is picked. Used on its own inside a dialog's form (e.g. adding a quizzer) or wrapped in
 * PersonLookupDialog.
 */
export default function PersonLookup({
    description,
    onSelect,
    eventId,
    excludeIds,
    hideExcluded = false,
    excludeWithScope = false,
    parentType = PersonParentType.Organization,
    parentId,
    allowParentChange,
    newEntityLabel,
    currentParent,
    requiredFields,
    hideOptionalFieldsOnPersonPage,
    newParentRegionId,
    newParentDistrictId,
    excludePeopleWithoutEmail = false,
    includeOnlyUsers = false,
    includeAllUsers = false,
    lockOnSelect = false,
    onStatusChange,
    actions }: Props) {

    const auth = AuthManager.useNanoStore();

    const [intermediateSearchText, setIntermediateSearchText] = useState<string | undefined>(undefined);
    const [searchText, setSearchText] = useState<string | undefined>(undefined);
    const [people, setPeople] = useState<Person[] | undefined>(undefined);
    const [currentPageNumber, setCurrentPageNumber] = useState<number | undefined>(0);
    const [pageCount, setPageCount] = useState<number>(0);
    const [isLoading, setIsLoading] = useState(false);
    const [isAssigning, setIsAssigning] = useState(false);
    const [isAdding, setIsAdding] = useState(false);
    const [loadingOrSavingError, setLoadingOrSavingError] = useState<string | null>(null);
    const [currentParentChurch, setCurrentParentChurch] = useState<Church | undefined>(
        () => {
            if (parentType === PersonParentType.Church && parentId) {
                return currentParent;
            }
            else {
                return undefined;
            }
        });

    const isBusy = isLoading || isAssigning || isAdding;

    useEffect(() => {
        onStatusChange?.(isBusy, isAdding);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isBusy, isAdding]);

    // If the panel is removed while busy (e.g. the caller hides it once a person is picked), tell the
    // caller it's no longer busy, so its Escape handling isn't left disabled.
    useEffect(() => {
        return () => onStatusChange?.(false, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const newPageNumber = currentPageNumber ?? 0;
        setIsLoading(true);

        // A newer search (e.g. the church filter changed while loading) replaces this one, so its
        // results are dropped instead of showing the previous church's people.
        let isStale = false;
        const useChurchFilter = !!(allowParentChange && parentType === PersonParentType.Church && currentParentChurch);

        PeopleService.getPeople(
            auth,
            15,
            newPageNumber,
            parentType,
            currentParentChurch?.Id ?? parentId ?? null,
            searchText,
            excludeWithScope,
            useChurchFilter,
            false, // Include people regardless of whether they are approved.
            false, // Indicates only potential duplicates should be listed.
            includeOnlyUsers,
            excludePeopleWithoutEmail,
            eventId ?? null,
            includeAllUsers)
            .then(page => {
                if (isStale) {
                    return;
                }

                setPeople(page.Items);
                setPageCount(page.PageCount ?? 0);
                setCurrentPageNumber(newPageNumber);

                setIsLoading(false);
                setLoadingOrSavingError(null);
            })
            .catch(err => {
                if (isStale) {
                    return;
                }

                setIsLoading(false);
                setLoadingOrSavingError(err.message ?? "Unknown error");
            });

        return () => {
            isStale = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchText, currentPageNumber, currentParentChurch]);

    // A new search starts on the first page: the current page may not exist in the new results, and
    // Pagination hides itself when there's only one page, so there'd be no way back. Blur with the
    // same text changes nothing, so it doesn't jump back from the page being viewed.
    const search = (text: string | undefined): void => {
        if (text !== searchText) {
            setSearchText(text);
            setCurrentPageNumber(0);
        }
    };

    const selectPerson = (person: Person): void => {
        if (lockOnSelect) {
            setIsAssigning(true);
        }
        else {
            setIsAdding(false);
        }

        onSelect(person);
    };

    const visiblePeople = people?.filter(
        person => !hideExcluded || !excludeIds?.has(person.Id!),
    );

    return (
        <>
            <div className="mt-0">
                {loadingOrSavingError && (
                    <div role="alert" className="alert alert-error mt-2 mb-2 w-full">
                        <FontAwesomeIcon icon="fas faCircleExclamation" />
                        <div>
                            <b>Error: </b> {loadingOrSavingError}
                        </div>
                    </div>)}
                {description && (
                    <p className="mt-0 mb-2">{description}</p>)}
                {allowParentChange && parentType === PersonParentType.Church && (
                    <div className="w-full mt-0 mb-0">
                        <div className="text-xs text-base-content/70 mt-0 mb-1">Church</div>
                        <ChurchLookup
                            regionId={newParentRegionId}
                            districtId={newParentDistrictId}
                            showTips={ChurchSearchTips.None}
                            currentChurch={currentParentChurch ? { id: currentParentChurch.Id!, displayName: currentParentChurch.Name } : undefined}
                            startWithSearch={false}
                            onSelect={(_, churchInfo, __) => {
                                setCurrentParentChurch(churchInfo);
                                setCurrentPageNumber(0);
                            }} />
                    </div>)}
                <div className="w-full mt-0">
                    <label className="input input-sm mt-4 w-full">
                        <FontAwesomeIcon icon="fas faSearch" classNames={["h-[1em]", "opacity-50"]} />
                        <input
                            type="text"
                            className="grow"
                            placeholder="Name"
                            value={intermediateSearchText ?? ""}
                            onChange={e => {
                                const currentValue = e.target.value;
                                const newText = DataTypeHelpers.isNullOrEmpty(currentValue)
                                    ? undefined
                                    : currentValue;
                                setIntermediateSearchText(newText);
                            }}
                            onBlur={() => search(intermediateSearchText)}
                            onKeyDown={e => {
                                if (e.key === "Enter") {
                                    // Search instead of submitting a form this panel is inside.
                                    e.preventDefault();
                                    search(intermediateSearchText);
                                }
                            }}
                            disabled={isBusy} />
                        {(intermediateSearchText?.length ?? 0) > 0 && (
                            <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                aria-label="Clear search"
                                onClick={() => {
                                    search(undefined);
                                    setIntermediateSearchText(undefined);
                                }}>
                                <FontAwesomeIcon icon="fas faCircleXmark" />
                            </button>)}
                    </label>
                </div>
            </div>
            {isBusy && (
                <div className="flex justify-center items-center mt-4">
                    <span className="loading loading-spinner loading-xl"></span>&nbsp;
                    {isLoading ? "Loading people ..." : isAssigning ? "Selecting person ..." : "Adding person ..."}
                </div>)}
            {!isBusy && (
                <>
                    <div className="mt-4">
                        {visiblePeople && visiblePeople.length > 0 && (
                            <div className="flex flex-wrap gap-4">
                                {visiblePeople.map(person => {
                                    return (
                                        <PersonCard
                                            key={`person_${person.Id}`}
                                            person={person}
                                            onSelect={selectPerson}
                                            isDisabled={excludeIds && excludeIds.has(person.Id!)} />);
                                })}
                            </div>)}
                        {(!visiblePeople || visiblePeople.length === 0) && (
                            <div role="alert" className="alert alert-info alert-outline">
                                <FontAwesomeIcon icon="far faLightbulb" />
                                <span className="text-base-content">
                                    No people match your search criteria.
                                </span>
                            </div>)}
                    </div>
                    <Pagination
                        currentPage={currentPageNumber ?? 0}
                        pages={pageCount ?? 0}
                        setPage={setCurrentPageNumber}
                        isLoading={isBusy} />
                </>)}
            {(newEntityLabel || actions) && (
                <div className="mt-4 text-right gap-2">
                    {newEntityLabel && (
                        <button
                            className={`btn btn-primary mt-0 ${actions ? "mr-2" : ""}`}
                            type="button"
                            disabled={isBusy}
                            onClick={() => setIsAdding(true)}>
                            <FontAwesomeIcon icon="fas faPlus" />&nbsp;New {newEntityLabel}
                        </button>)}
                    {actions}
                </div>)}

            {isAdding && (
                <PersonDialog
                    title={`New ${newEntityLabel ?? "Person"}`}
                    parentType={parentType}
                    parentId={allowParentChange && currentParentChurch ? currentParentChurch.Id : parentId}
                    eventId={eventId}
                    requiredFields={requiredFields ?? RequiredPersonFields.None}
                    hideOptionalFields={hideOptionalFieldsOnPersonPage ?? false}
                    currentChurch={currentParentChurch ?? currentParent ?? null}
                    newParentRegionId={newParentRegionId}
                    newParentDistrictId={newParentDistrictId}
                    onClose={(person) => {
                        if (person) {
                            selectPerson(person);
                        } else {
                            setIsAdding(false);
                        }
                    }}
                />
            )}
        </>
    );
}
