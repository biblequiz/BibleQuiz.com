import { useMemo } from "react";
import FontAwesomeIcon from "components/FontAwesomeIcon";
import { FILTERS_STORAGE_KEY, matchesFilter } from "components/EventListFilters";
import type { EventInfo, EventTypeList } from "types/EventTypes";
import { DataTypeHelpers } from "utils/DataTypeHelpers";
import type { EventFilterConfiguration } from "utils/SharedState";

interface Props {
    futureEvents: EventTypeList | null;
    recentSeasonEvents: EventTypeList | null;

    /**
     * Nationals Home pages that exist, keyed "<program>-<season>" (such as "tbq-2027"). Before its
     * Nationals starts, a Program with one links there instead of to the scores page.
     */
    nationalsHomes?: Record<string, string>;
}

interface LiveEvent {
    info: EventInfo;
    type: string;
    urlSlug: string;
}

interface NationalsEvent {
    info: EventInfo;
    type: string;
    isLive: boolean;
    daysUntil: number;
    href: string;
}

/** Programs whose Nationals get the home page banner, and how many days ahead it starts showing. */
const NATIONALS_PROGRAMS: readonly string[] = ["jbq", "tbq"];
const NATIONALS_WINDOW_DAYS = 90;
const NATIONALS_SLUG = "nationals/results/";

/** Short names for a Nationals in the trailing links: desktop and phone. */
const NATIONALS_SHORT_NAMES: Record<string, [string, string]> = {
    jbq: ["JBQ Festival", "JBQ"],
    tbq: ["TBQ Finals", "TBQ"],
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Happening Now (D4, D16): a one-line shortcut on the Task Chooser to the scores of events that are
 * live today. It uses the Event List's "live" rule and, when the visitor has saved Event List
 * filters, counts only the live events matching them, saying so with an icon and text.
 *
 * It also announces JBQ's National Festival and TBQ's National Finals from 90 days before they start
 * until they end, sharing the same line: a live Nationals leads ("Live now"), other live events
 * collapse into "+N more live", and upcoming Nationals become short links at the end. Saved filters
 * never hide a Nationals, which is for everyone.
 */
export default function HappeningNow({ futureEvents, recentSeasonEvents, nationalsHomes }: Props) {
    const lists = [futureEvents, recentSeasonEvents];
    const liveEvents = useMemo(() => findLiveEvents(lists), [futureEvents, recentSeasonEvents]);
    const nationals = useMemo(() => findNationals(lists, nationalsHomes ?? {}), [futureEvents, recentSeasonEvents, nationalsHomes]);
    const savedFilter = useMemo(readSavedFilter, []);

    const nationalsIds = new Set(nationals.map(n => n.info.id));
    const otherLive = liveEvents.filter(e => !nationalsIds.has(e.info.id));
    const liveNationals = nationals.filter(n => n.isLive);
    const upcomingNationals = nationals.filter(n => !n.isLive);

    if (otherLive.length === 0 && nationals.length === 0) {
        return null;
    }

    const filterLabel = savedFilter ? describeFilter(savedFilter) : null;
    const matching = savedFilter
        ? otherLive.filter(e => matchesFilter(savedFilter, e.urlSlug, e.info, e.type))
        : otherLive;

    // A live Nationals leads the line.
    if (liveNationals.length > 0) {
        return (
            <div className="bq-happening-now">
                <span aria-hidden="true" className="bq-happening-dot" />
                <span className="bq-happening-text">
                    <span className="bq-hn-full">Live now: </span>
                    {liveNationals.map((n, i) => (
                        <span key={n.info.id}>
                            {i > 0 && " · "}
                            <a href={n.href}>
                                <span className="bq-hn-full">{n.info.name}</span>
                                <span className="bq-hn-short">{(NATIONALS_SHORT_NAMES[n.type] ?? ["", n.type.toUpperCase()])[1]} live</span>
                            </a>
                        </span>
                    ))}
                </span>
                <span className="bq-happening-trophy bq-hn-full" aria-hidden="true"><FontAwesomeIcon icon="fas faTrophy" /></span>
                {liveNationals.length === 1 && (
                    <a className="bq-happening-link bq-hn-full" href={liveNationals[0].href}>
                        View scores <FontAwesomeIcon icon="fas faChevronRight" />
                    </a>
                )}
                {matching.length > 0 && (
                    <a className="bq-happening-link" href="/events/#live">
                        +{matching.length}<span className="bq-hn-full"> more live</span> <FontAwesomeIcon icon="fas faChevronRight" />
                    </a>
                )}
                {renderUpcomingLinks(upcomingNationals)}
            </div>);
    }

    // Upcoming Nationals and nothing else live: the line is about Nationals.
    if (otherLive.length === 0) {
        if (upcomingNationals.length === 1) {
            const n = upcomingNationals[0];
            const details = [n.info.dates, n.info.locationCity].filter(Boolean).join(" · ");
            return (
                <a href={n.href} className="bq-happening-now bq-happening-nationals">
                    <span className="bq-happening-trophy" aria-hidden="true"><FontAwesomeIcon icon="fas faTrophy" /></span>
                    <span className="bq-happening-text">
                        <span className="bq-hn-full">
                            {n.info.name}
                            {details && <span className="bq-happening-details"> · {details}</span>}
                            <span className="bq-happening-details"> · {describeDaysUntil(n.daysUntil)}</span>
                        </span>
                        <span className="bq-hn-short">{n.info.name.replace(/^\d{4}\s+/, "")} · {describeDaysUntil(n.daysUntil, true)}</span>
                    </span>
                    <span className="bq-happening-action">
                        <span className="bq-hn-full">Details</span>
                        <FontAwesomeIcon icon="fas faChevronRight" />
                    </span>
                </a>);
        }

        return (
            <div className="bq-happening-now bq-happening-nationals">
                <span className="bq-happening-trophy" aria-hidden="true"><FontAwesomeIcon icon="fas faTrophy" /></span>
                <span className="bq-happening-text bq-hn-full">Nationals:</span>
                {upcomingNationals.map(n => (
                    <a key={n.info.id} className="bq-happening-link" href={n.href}>
                        <span className="bq-hn-full">{n.info.name.replace(/^\d{4}\s+/, "")} {describeDaysUntil(n.daysUntil)}</span>
                        <span className="bq-hn-short">{(NATIONALS_SHORT_NAMES[n.type] ?? ["", n.type.toUpperCase()])[1]} {describeDaysUntil(n.daysUntil, true)}</span>
                        <FontAwesomeIcon icon="fas faChevronRight" />
                    </a>
                ))}
            </div>);
    }

    // Other events are live: the usual Happening Now line, with any upcoming Nationals at its end.
    let href: string;
    let text: string;
    let action: string;
    if (matching.length === 1) {
        const event = matching[0];
        href = `/${event.type}/seasons/${event.info.season}/${event.urlSlug}`;
        text = `Live now: ${event.info.name}`;
        action = "View scores";
    }
    else if (matching.length > 1) {
        href = "/events/#live";
        text = `${matching.length} events live now`;
        action = "See them";
    }
    else {
        href = "/events/#live";
        text = "No live events in your area";
        action = `${otherLive.length} live elsewhere`;
    }

    const filterChip = filterLabel && matching.length > 0 && (
        <span className="bq-happening-filter" title="Counting only events that match your saved Event List filters">
            <FontAwesomeIcon icon="fas faFilter" />
            {filterLabel}
        </span>);

    if (upcomingNationals.length === 0) {
        return (
            <a href={href} className="bq-happening-now">
                <span aria-hidden="true" className="bq-happening-dot" />
                <span className="bq-happening-text">{text}</span>
                {filterChip}
                <span className="bq-happening-action">
                    {action}
                    <FontAwesomeIcon icon="fas faChevronRight" />
                </span>
            </a>);
    }

    return (
        <div className="bq-happening-now">
            <span aria-hidden="true" className="bq-happening-dot" />
            <a className="bq-happening-text" href={href}>{text}</a>
            {filterChip}
            <a className="bq-happening-link bq-hn-full" href={href}>
                {action} <FontAwesomeIcon icon="fas faChevronRight" />
            </a>
            {renderUpcomingLinks(upcomingNationals)}
        </div>);
}

/** Short trailing links for Nationals that haven't started: "🏆 JBQ Festival in 12 days ›". */
function renderUpcomingLinks(upcoming: NationalsEvent[]) {
    return upcoming.map((n, i) => {
        const [desktopName, phoneName] = NATIONALS_SHORT_NAMES[n.type] ?? [n.type.toUpperCase(), n.type.toUpperCase()];
        return (
            <a key={n.info.id} className={`bq-happening-link${i === 0 ? " bq-happening-push" : ""}`} href={n.href}>
                <FontAwesomeIcon icon="fas faTrophy" />
                <span className="bq-hn-full">{desktopName} {describeDaysUntil(n.daysUntil)}</span>
                <span className="bq-hn-short">{phoneName} {describeDaysUntil(n.daysUntil, true)}</span>
                <FontAwesomeIcon icon="fas faChevronRight" />
            </a>);
    });
}

function describeDaysUntil(days: number, short = false): string {
    if (short) {
        return `${days}d`;
    }

    return days === 1 ? "tomorrow" : `in ${days} days`;
}

function startOfToday(): Date {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
}

function findLiveEvents(lists: (EventTypeList | null)[]): LiveEvent[] {
    const today = startOfToday();
    const seen = new Set<string>();
    const result: LiveEvent[] = [];
    for (const list of lists) {
        if (!list) {
            continue;
        }

        for (const type in list) {
            for (const urlSlug in list[type]) {
                const info = list[type][urlSlug];
                if (!info.isVisible || info.isReport || !info.startDate || !info.endDate || seen.has(info.id)) {
                    continue;
                }

                // Same rule as the Event List: live while today is between the start and end dates.
                const start = DataTypeHelpers.parseDateOnly(info.startDate)!;
                const end = DataTypeHelpers.parseDateOnly(info.endDate)!;
                if (start <= today && end >= today) {
                    seen.add(info.id);
                    result.push({ info, type, urlSlug });
                }
            }
        }
    }

    return result.sort((a, b) => a.info.name.localeCompare(b.info.name));
}

/**
 * Finds each Program's Nationals that is live or starts within NATIONALS_WINDOW_DAYS, soonest first.
 */
function findNationals(lists: (EventTypeList | null)[], nationalsHomes: Record<string, string>): NationalsEvent[] {
    const today = startOfToday();
    const result: NationalsEvent[] = [];
    for (const type of NATIONALS_PROGRAMS) {
        let found: NationalsEvent | null = null;
        for (const list of lists) {
            const info = list?.[type]?.[NATIONALS_SLUG];
            if (!info || !info.isVisible || info.isReport || !info.startDate || !info.endDate) {
                continue;
            }

            const start = DataTypeHelpers.parseDateOnly(info.startDate)!;
            const end = DataTypeHelpers.parseDateOnly(info.endDate)!;
            const daysUntil = Math.round((start.getTime() - today.getTime()) / DAY_MS);
            if (end < today || daysUntil > NATIONALS_WINDOW_DAYS) {
                continue;
            }

            const isLive = start <= today;
            const scoresHref = `/${type}/seasons/${info.season}/${NATIONALS_SLUG}`;
            const candidate: NationalsEvent = {
                info,
                type,
                isLive,
                daysUntil,
                href: isLive ? scoresHref : (nationalsHomes[`${type}-${info.season}`] ?? scoresHref),
            };

            // The same event can be in both lists; keep the soonest.
            if (!found || candidate.daysUntil < found.daysUntil) {
                found = candidate;
            }
        }

        if (found) {
            result.push(found);
        }
    }

    return result.sort((a, b) => a.daysUntil - b.daysUntil);
}

/**
 * Reads the visitor's saved Event List filters, keeping only region, district and Program. Search
 * text is a one-off lookup, so it doesn't narrow Happening Now.
 */
function readSavedFilter(): EventFilterConfiguration | null {
    try {
        const serialized = localStorage.getItem(FILTERS_STORAGE_KEY);
        const saved = serialized ? JSON.parse(serialized) as EventFilterConfiguration : null;
        if (!saved || (!saved.regionId && !saved.districtId && !saved.typeFilter)) {
            return null;
        }

        return {
            isLoaded: true,
            regionId: saved.regionId,
            districtId: saved.districtId,
            typeFilter: saved.typeFilter,
        } as EventFilterConfiguration;
    }
    catch {
        return null;
    }
}

function describeFilter(filter: EventFilterConfiguration): string {
    const program = filter.typeFilter ? `${filter.typeFilter.toUpperCase()} ` : "";
    if (filter.districtId) {
        return `${program}in your district`;
    }
    else if (filter.regionId) {
        return `${program}in your region`;
    }

    return `${program}only`;
}
