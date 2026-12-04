import CoordinatorTabContent from "components/scores/CoordinatorTabContent";
import ScheduleGridTabContent from "components/scores/ScheduleGridTabContent";
import StatsTabContent from "components/scores/StatsTabContent";
import TeamOrRoomScheduleTabContent from "components/scores/TeamOrRoomScheduleTabContent";
import type { ScoringDatabaseProviderContext } from "./ScoringDatabaseProvider";
import { useOutletContext } from "react-router-dom";
import { useEffect, useState } from "react";
import FontAwesomeIcon from "components/FontAwesomeIcon";
import { DatabasesService } from "types/services/DatabasesService";
import { sharedEventScoringReportState } from "utils/SharedState";
import { TeamAndQuizzerFavorites } from "types/TeamAndQuizzerFavorites";
import PrintDialogContent, { PrintDialogModalId } from "components/scores/PrintDialogContent";
import PrintDialogResolver from "components/scores/PrintDialogResolver";

interface Props {
}

const teamScheduleTabId = "team_schedule_tab";
const roomScheduleTabId = "room_schedule_tab";
const scheduleGridTabId = "schedule_grid_tab";
const coordinatorTabId = "coordinator_grid_tab";
const statsTabId = "stats_tab";

// Event and database of the report in sharedEventScoringReportState, which outlives this page.
let loadedReportKey: string | null = null;

export default function ScoringDatabaseLiveScoresPage({ }: Props) {
    const {
        auth,
        eventId,
        databaseId } = useOutletContext<ScoringDatabaseProviderContext>();

    const [selectedTab, setSelectedTab] = useState<string>(coordinatorTabId);
    const [isReloading, setIsReloading] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        if (!eventId || !databaseId) return;

        const reportKey = `${eventId}/${databaseId}`;
        if (!isReloading && loadedReportKey === reportKey && sharedEventScoringReportState.get()) {
            setIsLoading(false);
            return;
        }

        let isCancelled = false;

        setIsLoading(true);
        setLoadError(null);
        loadedReportKey = null;
        sharedEventScoringReportState.set(null);

        DatabasesService.getEventScoringReport(auth, eventId, databaseId)
            .then(report => {
                if (isCancelled) return;

                loadedReportKey = reportKey;
                sharedEventScoringReportState.set({
                    report: report,
                    favorites: TeamAndQuizzerFavorites.load(),
                    teamIndex: null,
                    quizzerIndex: null,
                    error: null
                });

                setIsReloading(false);
                setIsLoading(false);
                setLoadError(null);;
            })
            .catch(err => {
                if (isCancelled) return;

                sharedEventScoringReportState.set(null);
                setLoadError(err.message || "Failed to load live scores.");
                setIsLoading(false);
            });

        return () => { isCancelled = true; };
    }, [auth, eventId, databaseId, isReloading]);

    // Loading state
    if (isLoading) {
        return (
            <div className="hero bg-base-300 rounded-2xl shadow-lg">
                <div className="hero-content text-center py-16 px-8">
                    <div className="max-w-4xl">
                        <h1 className="text-3xl font-bold text-base-content mb-4">
                            <span className="loading loading-spinner loading-lg"></span>
                            <span className="ml-4">Loading Live Scores ...</span>
                        </h1>
                        <p className="text-lg text-base-content/70 mb-8">
                            The live scores are being downloaded from the server. This should only take a few seconds.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    // Error state
    if (loadError) {
        return (
            <div className="hero bg-base-300 rounded-2xl shadow-lg">
                <div className="hero-content text-center py-16 px-8">
                    <div className="max-w-4xl">
                        <h1 className="text-3xl font-bold text-base-content mb-4">
                            <FontAwesomeIcon icon="fas faTriangleExclamation" />
                            <span className="ml-4">Error</span>
                        </h1>
                        <p className="text-lg text-base-content/70 mb-8">{loadError}</p>
                    </div>
                </div>
            </div>
        );
    }

    const eventName = sharedEventScoringReportState.get()?.report?.EventName ?? "Live Scores";

    return (
        <>
            <div className="flex gap-2 hide-on-print">
                <button type="button" className="btn btn-primary" onClick={() => {
                    setIsReloading(true);
                    setIsLoading(true);
                    setLoadError(null);
                }}>
                    <FontAwesomeIcon icon="fas faArrowsRotate" /> Refresh Scores
                </button>
                <button
                    type="button"
                    className="btn btn-primary mt-0"
                    onClick={() => (document.getElementById(PrintDialogModalId) as HTMLDialogElement | null)?.showModal()}>
                    <FontAwesomeIcon icon="fas faPrint" /> Print
                </button>
            </div>
            <div className="tabs tabs-border hide-on-print">
                <input
                    type="radio"
                    name="live_score_tabs"
                    className="tab"
                    aria-label="Stats"
                    checked={selectedTab === statsTabId}
                    onChange={() => setSelectedTab(statsTabId)} />
                <div className="tab-content p-0" id={statsTabId}>
                    <StatsTabContent eventId={eventId} />
                </div>

                <input
                    type="radio"
                    name="live_score_tabs"
                    className="tab"
                    aria-label="Teams/Quizzers"
                    checked={selectedTab === teamScheduleTabId}
                    onChange={() => setSelectedTab(teamScheduleTabId)} />
                <div className="tab-content p-0" id={teamScheduleTabId}>
                    <TeamOrRoomScheduleTabContent
                        type="Team"
                        eventId={eventId}
                        schedulesTabId={teamScheduleTabId}
                    />
                </div>

                <input
                    type="radio"
                    name="live_score_tabs"
                    className="tab"
                    aria-label="Room"
                    checked={selectedTab === roomScheduleTabId}
                    onChange={() => setSelectedTab(roomScheduleTabId)} />
                <div className="tab-content p-0" id={roomScheduleTabId}>
                    <TeamOrRoomScheduleTabContent
                        type="Room"
                        eventId={eventId}
                        schedulesTabId={roomScheduleTabId}
                    />
                </div>

                <input
                    type="radio"
                    name="live_score_tabs"
                    className="tab"
                    aria-label="Grid"
                    checked={selectedTab === scheduleGridTabId}
                    onChange={() => setSelectedTab(scheduleGridTabId)} />
                <div className="tab-content p-0" id={scheduleGridTabId}>
                    <ScheduleGridTabContent
                        eventId={eventId}
                        schedulesTabId={scheduleGridTabId}
                    />
                </div>

                <input
                    type="radio"
                    name="live_score_tabs"
                    className="tab"
                    aria-label="Coordinator"
                    checked={selectedTab === coordinatorTabId}
                    onChange={() => setSelectedTab(coordinatorTabId)} />
                <div className="tab-content p-0">
                    <CoordinatorTabContent eventId={eventId} />
                </div>
            </div>
            <dialog id={PrintDialogModalId} className="modal">
                <div className="modal-box w-full max-w-5xl">
                    <form method="dialog">
                        <button className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2">✕</button>
                    </form>
                    <PrintDialogContent
                        eventId={eventId}
                        eventName={eventName}
                        meets={null}
                    />
                </div>
            </dialog>
            <PrintDialogResolver
                eventId={eventId}
                event={null}
                teamScheduleTabId={teamScheduleTabId}
                roomScheduleTabId={roomScheduleTabId}
                scheduleGridTabId={scheduleGridTabId}
            />
            <style>{"@media print { @page { size: landscape; } }"}</style>
        </>);
}