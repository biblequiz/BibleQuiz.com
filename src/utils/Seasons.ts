import { fileExists, getAstroRootSourcePath, getFilesByWildcard } from "./FileSystem";

/**
 * Retrieves all available seasons.
 * 
 * @param metaUrl URL for the current module.
 * @param minSeason Optional minimum season to include.
 * @returns Ordered (in descending order) array of seasons.
 */
export async function getSeasons(metaUrl: string, minSeason?: number): Promise<number[]> {

    const rootSourcePath = await getAstroRootSourcePath(metaUrl);
    const patternSuffix = "/index.mdx";
    const seasonFiles = await getFilesByWildcard(
        `${rootSourcePath}/content/docs`,
        "*/Seasons/[0-9][0-9][0-9][0-9]" + patternSuffix,
    );

    const uniqueSeasons = new Set<number>();
    for (const file of seasonFiles) {
        const startPosition = file.lastIndexOf(
            "/",
            file.length - patternSuffix.length - 1,
        );
        if (startPosition >= 0) {
            const parts = file
                .substring(startPosition + 1, file.length - patternSuffix.length)
                .split("/");
            if (parts.length === 1) {
                const fileSeason = parseInt(parts[0]);
                if (!minSeason || fileSeason >= minSeason) {
                    uniqueSeasons.add(fileSeason);
                }
            }
        }
    }

    const seasons = Array.from(uniqueSeasons);
    seasons.sort((a, b) => b - a);

    return seasons;
}

/**
 * Calculates the link to the current season's results page.
 * @param metaUrl URL for the current module.
 * @param eventType Type of the event.
 * 
 * @returns URL for the current season's results page (if it exists) or the season page if not.
 */
export async function getCurrentSeasonResultsUrl(
    metaUrl: string,
    eventType: string): Promise<string | undefined> {

    const rootSourcePath = await getAstroRootSourcePath(metaUrl);

    const rootSeasonsForType = `${rootSourcePath}/content/docs/${eventType}/Seasons`;

    const seasons = await getSeasons(metaUrl);
    for (const season of seasons) {
        if (await fileExists(`${rootSourcePath}/data/generated/seasons/${season}/events.json`)) {
            if (
                await fileExists(`${rootSeasonsForType}/${season}/results.mdx`)
            ) {
                return `/${eventType}/seasons/${season}/results/`;
            } else {
                return `/${eventType}/seasons/${season}/`;
            }
        }
    }
}

/**
 * The Current Season: the one before the Next Season (the highest season folder).
 *
 * @param metaUrl URL for the current module.
 */
export async function getCurrentSeason(metaUrl: string): Promise<number> {
    // Every page's title asks for this, and the season folders don't change during a build.
    currentSeasonPromise ??= getSeasons(metaUrl)
        .then(([nextSeason, currentSeason]) => currentSeason ?? nextSeason)
        .catch((error) => {
            // A failed lookup isn't kept, so the next page can try again.
            currentSeasonPromise = undefined;
            throw error;
        });
    return currentSeasonPromise;
}

let currentSeasonPromise: Promise<number> | undefined;

/**
 * Finds the newest copy of a season-specific download in public/assets/<season>/, so pages link
 * to this season's file without being edited each year. Seasons after the Current Season are
 * skipped, and earlier seasons are used when the Current Season doesn't have the file yet.
 *
 * @param metaUrl URL for the current module.
 * @param fileNamePattern Pattern the file's name must match, such as /_BQ-Essentials-Sheet\.pdf$/i.
 * @returns The file's URL (such as "/assets/2027/26-27_BQ-Essentials-Sheet.pdf"), or null if no
 *          season has it.
 */
export async function getLatestSeasonAssetUrl(
    metaUrl: string,
    fileNamePattern: RegExp,
): Promise<string | null> {

    const rootSourcePath = await getAstroRootSourcePath(metaUrl);
    const assetsPath = `${rootSourcePath}/../public/assets`;
    const currentSeason = await getCurrentSeason(metaUrl);

    const files = await getFilesByWildcard(assetsPath, "[0-9][0-9][0-9][0-9]/*");
    const matches = files
        .map((file) => {
            const parts = file.split("/");
            return { season: parseInt(parts[parts.length - 2]), name: parts[parts.length - 1] };
        })
        .filter((f) => f.season <= currentSeason && fileNamePattern.test(f.name))
        .sort((a, b) => b.season - a.season || b.name.localeCompare(a.name));

    return matches.length > 0 ? `/assets/${matches[0].season}/${matches[0].name}` : null;
}
