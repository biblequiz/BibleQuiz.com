import { ArchiveVersionsContext, type ArchiveVersionManifest } from "components/apps/ArchivePendingBanner";
import { createHashRouter, RouterProvider, Outlet, useLocation, useBlocker } from 'react-router-dom';
import { useStore } from '@nanostores/react';
import { useEffect, useState } from 'react';
import { BlockerCallbackResult, sharedDirtyWindowState, sharedRequireBlockerCallback } from 'utils/SharedState';
import ConfirmationDialog from '../../ConfirmationDialog';
import ProtectedRoute from '../../auth/ProtectedRoute';
import { reactSidebarEntries } from 'components/sidebar/ReactSidebar';
import ErrorPage from '../ErrorPage';
import NotFoundError from 'components/NotFoundError';
import { AuthManager } from 'types/AuthManager';
import EventReportSettingsPage from './report/EventReportSettingsPage';
import SeasonReportDevicesPage from './report/SeasonReportDevicesPage';
import SeasonReportProvider from './SeasonReportProvider';

interface Props {
    loadingElementId: string;
}

function RootLayout({ loadingElementId }: Props) {

    const auth = AuthManager.useNanoStore();

    useEffect(() => {
        const fallback = document.getElementById(loadingElementId);
        if (fallback) fallback.style.display = "none";
    }, [loadingElementId]);

    // Subscribe to dirty state
    const [showPrompt, setShowPrompt] = useState(false);

    useStore(sharedDirtyWindowState);
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) => {
            if (sharedDirtyWindowState.get() &&
                currentLocation.pathname !== nextLocation.pathname) {

                const callback = sharedRequireBlockerCallback.get();
                if (callback) {
                    const result = callback(nextLocation.pathname);
                    if (result === BlockerCallbackResult.Allow) {
                        sharedRequireBlockerCallback.set(null);
                        return false;
                    }

                    setShowPrompt(result === BlockerCallbackResult.ShowPrompt);
                    return true;
                }
                else {
                    setShowPrompt(true);
                    return true;
                }
            }

            sharedRequireBlockerCallback.set(null);
            return false;
        }
    );

    const location = useLocation();

    // A season report has no event, so it has no event links in the sidebar. Its pages are reached from the tabs
    // under its title.
    useEffect(() => {
        reactSidebarEntries.set({
            showParent: auth.userProfile?.canManageEvents ?? false,
            refreshShowParent: (s, p) => s.showParent = p?.canManageEvents ?? false,
            entries: []
        });
    }, [location.pathname, auth, blocker]);

    return (
        <>
            {blocker.state === "blocked" && showPrompt && (
                <ConfirmationDialog
                    title="Unsaved Changes"
                    yesLabel="Leave Page"
                    onYes={() => {
                        sharedDirtyWindowState.set(false);
                        blocker.proceed();
                    }}
                    noLabel="Stay on Page"
                    onNo={() => blocker.reset()}
                    className="sm:w-full lg:w-1/2"
                >
                    You have unsaved changes on this page. Are you sure you want to leave?
                </ConfirmationDialog>)}
            <Outlet />
        </>);
}

const router = createHashRouter([
    {
        path: "/",
        element: <RootLayout loadingElementId="report-fallback" />,
        errorElement: <ErrorPage loadingElementId="report-fallback" />,
        children: [
            {
                path: "/",
                element: <ProtectedRoute permissionCheck={profile => profile.canManageEvents} />,
                children: [
                    {
                        path: "/:reportId",
                        element: <SeasonReportProvider />,
                        children: [
                            {
                                path: "/:reportId",
                                element: <EventReportSettingsPage />
                            },
                            {
                                path: "/:reportId/devices",
                                element: <SeasonReportDevicesPage />
                            }
                        ]
                    }
                ]
            },
            {
                path: "*",
                element: <NotFoundError />
            },
        ]
    }
]);

interface RootProps {
    /** Archive versions published with the site, embedded at build time. */
    archiveVersions?: ArchiveVersionManifest;
}

export default function SeasonReportRoot({ archiveVersions }: RootProps) {
    return (
        <ArchiveVersionsContext.Provider value={archiveVersions ?? null}>
            <RouterProvider router={router} />
        </ArchiveVersionsContext.Provider>);
}