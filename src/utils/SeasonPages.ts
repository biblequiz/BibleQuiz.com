import { getCollection } from "astro:content";

export type Program = "jbq" | "tbq";

export interface SeasonPageLink {
    label: string;
    href: string;
}

export interface SeasonSummary {
    program: Program;
    season: number;

    /** The season as visitors say it, such as "2025–26" for the 2026 season. */
    label: string;

    /** The season's material, such as "Acts", when its overview page names it. */
    material: string | null;

    /** The season's pages, in a fixed order for the pages every season tends to have. */
    links: SeasonPageLink[];
}

/** Labels and order for the pages a season folder usually has; others follow, by title. */
const KNOWN_PAGES: readonly [string, string][] = [
    ["", "Overview"],
    ["results", "Results"],
    ["nationals", "Nationals"],
    ["writers-tips", "Writers' tips"],
    ["scripture-portion-updates", "Scripture updates"],
    ["master-memorization", "Master memorization"],
    ["national-memorization", "National memorization"],
    ["discipleship", "Discipleship"],
    ["events", "Tournaments & training"],
    ["rules", "Rules"],
    ["awards", "Awards"],
];

/** Folders that hold one page per event; those are reached from the season's results. */
const EVENT_FOLDERS = /^(districts|regionals|tournaments|other)\//;

export function getSeasonLabel(season: number): string {
    return `${season - 1}–${String(season).slice(-2)}`;
}

/**
 * Summarises every season of a Program that has pages, newest first, from the content folders, so
 * a season's links never need editing by hand.
 *
 * @param program "jbq" or "tbq".
 * @param beforeSeason Optional: only seasons before this one (the Current Season, for the
 *                     Previous seasons page).
 */
export async function getSeasonSummaries(program: Program, beforeSeason?: number): Promise<SeasonSummary[]> {
    const docs = await getCollection("docs");
    const pattern = new RegExp(`^${program}/seasons/(\\d{4})(?:/(.+))?$`);

    const bySeason = new Map<number, { path: string; title: string; label: string; material: string | null }[]>();
    for (const doc of docs) {
        const match = pattern.exec(doc.id.toLowerCase());
        if (!match) {
            continue;
        }

        const season = parseInt(match[1]);
        if (beforeSeason && season >= beforeSeason) {
            continue;
        }

        const pages = bySeason.get(season) ?? [];
        pages.push({
            path: match[2] ?? "",
            title: doc.data.title,
            label: doc.data.sidebar?.label ?? doc.data.title,
            material: doc.data.material ?? null,
        });
        bySeason.set(season, pages);
    }

    const summaries: SeasonSummary[] = [];
    for (const [season, pages] of bySeason) {
        const base = `/${program}/seasons/${season}/`;
        const hrefFor = (path: string) => path ? `${base}${path}/` : base;
        const has = (path: string) => pages.some((p) => p.path === path);

        const links: SeasonPageLink[] = [];
        for (const [path, label] of KNOWN_PAGES) {
            // A JBQ season's own page is its results.
            if (path === "" && program === "jbq") {
                if (has("")) {
                    links.push({ label: "Results", href: base });
                }
                continue;
            }

            if (has(path)) {
                links.push({ label, href: hrefFor(path) });
            }
            else if (path === "nationals" && has("nationals/results")) {
                // Some seasons have only a Nationals results page.
                links.push({ label, href: hrefFor("nationals/results") });
            }
        }

        const knownPaths = new Set(KNOWN_PAGES.map(([path]) => path));
        const others = pages
            .filter((p) => p.path && !p.path.includes("/") && !knownPaths.has(p.path))
            .filter((p) => !EVENT_FOLDERS.test(`${p.path}/`))
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((p) => ({ label: describeOtherPage(p.path, p.label), href: hrefFor(p.path) }));
        links.push(...others);

        const overview = pages.find((p) => p.path === "");
        const material = overview
            ? overview.material ?? /^\d{4}:\s*(.+)$/.exec(overview.title)?.[1] ?? null
            : null;

        summaries.push({ program, season, label: getSeasonLabel(season), material, links });
    }

    return summaries.sort((a, b) => b.season - a.season);
}

/**
 * Finds a season's Nationals page: its Nationals Home when the season has a Nationals folder with
 * one (TBQ), otherwise its Nationals results page (JBQ's National Festival, which the event
 * generation creates once the event exists), otherwise a single-page Nationals.
 *
 * @returns The page's URL, or null if the season has no Nationals page yet.
 */
export async function getNationalsPageHref(program: Program, season: number): Promise<string | null> {
    const docs = await getCollection("docs");
    const base = `${program}/seasons/${season}/nationals`;
    for (const id of [base, `${base}/results`]) {
        if (docs.some((d) => d.id.toLowerCase() === id)) {
            return `/${id}/`;
        }
    }

    return null;
}

/**
 * A folder's own page is often titled just "Overview" (such as 2023's "Updated Rules/"), which
 * says nothing next to the season's real Overview; name it after its folder instead.
 */
function describeOtherPage(path: string, label: string): string {
    if (!/^(overview|index)$/i.test(label.trim())) {
        return label;
    }

    const words = path.replace(/[-_]+/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
}
