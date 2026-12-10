import FontAwesomeIcon from "../FontAwesomeIcon";
import { AuthManager, PopupType, UserProfileType } from 'types/AuthManager';
import ConfirmationDialog from "../ConfirmationDialog";
import type { JSX } from "react";
import { sharedGlobalStatusToast } from "utils/SharedState";

export enum AuthButtonType {
    Desktop,
    Mobile,
    ProtectedRoute,

    /** The site header's account menu, shown at every screen size (D29). */
    Header
}

interface Props {
    type: AuthButtonType;
}

export default function AuthButton({ type }: Props) {

    const authManager = AuthManager.useNanoStore();

    const isHeader = type === AuthButtonType.Header;
    const isMobile = type !== AuthButtonType.Desktop && !isHeader;
    const isActiveViewportForType =
        type === AuthButtonType.ProtectedRoute ||
        isHeader ||
        (typeof window !== "undefined" &&
            window.matchMedia(type === AuthButtonType.Desktop ? "(min-width: 1024px)" : "(max-width: 1023px)").matches);

    const userProfile = authManager.userProfile;
    let buttonElement: JSX.Element;
    if (authManager.popupType === PopupType.LoginRequired) {
        buttonElement = (
            <button
                // In the header, outlined like its other buttons: the header is the primary color itself.
                className={isHeader ? "btn btn-sm h-10 m-0 btn-ghost border border-white/40 text-white" : "btn btn-primary mt-0 mb-0"}
                onClick={() => {
                    authManager.login();
                }}>
                {isHeader
                    // Below 50rem the header has room only for "Sign in" beside Menu (ModernApps#2663).
                    ? <><span className="max-[50rem]:hidden">Sign In Again</span><span className="min-[50rem]:hidden">Sign in</span></>
                    : "Sign In Again"}
            </button>);
    }
    else if (authManager.popupType != PopupType.None || authManager.isRetrievingProfile) {
        const busyLabel = authManager.popupType === PopupType.Logout
            ? "Logging Out"
            : authManager.popupType === PopupType.Login
                ? "Logging In"
                : "Refreshing Profile";

        buttonElement = (
            <>
                {/* Narrower in the header below 50rem, so Menu stays on screen on 320px phones (ModernApps#2663). */}
                <div className={`${isMobile ? "w-full" : `w-24 text-xs${isHeader ? " max-[50rem]:w-16" : ""}`} text-center`}>
                    <div>{busyLabel}</div>
                    <progress className="progress"></progress>
                    {type === AuthButtonType.ProtectedRoute && (
                        <span className="italic">Sometimes this takes 10+ seconds ...</span>
                    )}
                </div>
                {authManager.popupType === PopupType.LoginConfirmationDialog && isActiveViewportForType && (
                    <div className="text-base-content">
                        <ConfirmationDialog
                            title="Sign-In Required"
                            yesLabel="Sign In"
                            onYes={() => authManager.login()}
                            noLabel="Cancel"
                            onNo={() => authManager.logout()}>
                            <p>
                                Your session has expired or you have signed out. You need to sign in again
                                to avoid losing any unsaved changes.
                            </p>
                        </ConfirmationDialog>
                    </div>)}
            </>);
    }
    else if (userProfile) {

        if (userProfile.type === UserProfileType.NotConfigured) {
            return null;
        }

        const displayName = userProfile.displayName || "Unknown User";
        const hasPermissions = !authManager.isImpersonating && (!!userProfile.organizationPermission ||
            (userProfile.regionPermissions && Object.keys(userProfile.regionPermissions).length > 0) ||
            (userProfile.districtPermissions && Object.keys(userProfile.districtPermissions).length > 0) ||
            (userProfile.churchPermissions && userProfile.churchPermissions.size > 0));
        const canManagePayouts = !authManager.isImpersonating && userProfile.isPayoutManager;
        // In the header the name is capped narrower at 76-85rem, where it shares the row with the Task links.
        // Below 50rem, where search is also just an icon, it is an icon-only square so Menu stays on screen on phones
        // (ModernApps#2663), and the name heads the dropdown instead.
        const buttonClassName = isHeader
            ? `btn btn-sm h-10 m-0 max-[50rem]:w-10 max-[50rem]:px-0 max-w-40 md:max-w-60 min-[76rem]:max-w-40 min-[85rem]:max-w-60 ${authManager.isImpersonating ? "btn-error text-white" : "btn-ghost border border-white/40 text-white"}`
            : authManager.isImpersonating ? "btn btn-error text-white m-1" : "btn btn-primary m-1";
        const buttonLabel = authManager.isImpersonating ? `Impersonating: ${displayName}` : displayName;

        buttonElement = (
            // Whole class names, so Tailwind generates both: with `dropdown-${...}` it generated neither, and the dropdown
            // ran off the right edge under the icon-only header button.
            <div className={`dropdown ${isMobile ? "dropdown-start" : "dropdown-end"}`}>
                <div tabIndex={0} role="button" className={buttonClassName} aria-label={isHeader ? buttonLabel : undefined}>
                    <FontAwesomeIcon icon={authManager.isImpersonating ? "fas faUserSecret" : "fas faUser"} />
                    {isHeader
                        ? <span className="truncate hidden min-[50rem]:inline">&nbsp;{buttonLabel}</span>
                        : <>&nbsp;<span className="truncate">{buttonLabel}</span></>}
                </div>
                <ul
                    tabIndex={0}
                    className="dropdown-content menu bg-base-100 rounded-box z-1 w-52 p-2 shadow-sm"
                >
                    {isHeader && (
                        <li className="menu-title text-base-content min-[50rem]:hidden">
                            <span className="truncate">{buttonLabel}</span>
                        </li>
                    )}
                    <li>
                        <a
                            href="/admin/profile"
                            className="text-base-content">
                            <FontAwesomeIcon icon="fas faIdCard" />
                            My Profile
                        </a>
                    </li>
                    {isHeader && (
                        <li>
                            <a
                                href="/my-registrations/"
                                className="text-base-content">
                                <FontAwesomeIcon icon="fas faClipboardList" />
                                My registrations
                            </a>
                        </li>
                    )}
                    {authManager.isImpersonating && (
                        <li className="text-base-content">
                            <a
                                className="text-base-content"
                                onClick={() => {
                                    authManager.stopImpersonating()
                                        .then(() => window.location.assign('/'))
                                        .catch(error => {
                                            sharedGlobalStatusToast.set({
                                                type: "error",
                                                title: "Unable to Stop Impersonating",
                                                message: (error as Error)?.message || "An error occurred while stopping impersonation.",
                                                timeout: 10000,
                                            });
                                        });
                                }}>
                                <FontAwesomeIcon icon="fas faUserSlash" />
                                Stop Impersonating
                            </a>
                        </li>
                    )}
                    {isHeader && (hasPermissions || canManagePayouts) && (
                        <li>
                            <a
                                href="/manage/"
                                className="text-base-content">
                                <FontAwesomeIcon icon="fas faLock" />
                                Manage events, people &amp; more
                            </a>
                        </li>
                    )}
                    {!isHeader && hasPermissions && (
                        <li>
                            <a
                                href="/admin/permissions"
                                className="text-base-content">
                                <FontAwesomeIcon icon="fas faShieldHalved" />
                                Perms. &amp; People
                            </a>
                        </li>
                    )}
                    {!isHeader && canManagePayouts && (
                        <li>
                            <a
                                href="/admin/payouts"
                                className="text-base-content">
                                <FontAwesomeIcon icon="fas faSackDollar" />
                                Payout Manager
                            </a>
                        </li>
                    )}
                    <li>
                        <a
                            className="text-base-content"
                            onClick={() => {
                                if (authManager.popupType == PopupType.None) {
                                    authManager.logout();
                                }
                            }}>
                            <FontAwesomeIcon icon="fas faArrowRightFromBracket" />
                            Sign Out
                        </a>
                    </li>
                </ul>
            </div>);
    }
    else {
        // Someone new gets their own button, which opens the sign-in page on its "Create account" screen. Students
        // should sign up with Google: typing a Gmail address there makes a separate email-and-password account instead.
        const isProtectedRoute = type === AuthButtonType.ProtectedRoute;
        const isBusy = authManager.popupType != PopupType.None;
        const layoutClassName = isProtectedRoute
            ? "flex flex-col items-center gap-3"
            : isMobile ? "flex flex-col gap-2 w-full" : "flex gap-2";

        buttonElement = (
            isHeader
                ? (
                    // "Create account" joins "Sign in" only from 80rem: below that it doesn't fit beside the Task links (76rem and up).
                    <div className="flex gap-2">
                        <button
                            className="btn btn-sm h-10 m-0 btn-ghost border border-white/40 text-white"
                            disabled={isBusy}
                            onClick={() => {
                                authManager.login();
                            }}>
                            Sign in
                        </button>
                        <button
                            className="btn btn-sm h-10 m-0 btn-ghost text-white hidden min-[80rem]:inline-flex"
                            disabled={isBusy}
                            onClick={() => {
                                authManager.login(true);
                            }}>
                            Create account
                        </button>
                    </div>)
                : (
                    <div className={layoutClassName}>
                        <button
                            className="btn btn-primary mt-0 mb-0"
                            disabled={isBusy}
                            onClick={() => {
                                authManager.login();
                            }}>
                            Sign In
                        </button>
                        <button
                            className="btn btn-outline btn-primary mt-0 mb-0"
                            disabled={isBusy}
                            onClick={() => {
                                authManager.login(true);
                            }}>
                            {isProtectedRoute ? "New here? Create an account" : "Create Account"}
                        </button>
                        {isProtectedRoute && (
                            <p className="text-sm text-base-content/70 max-w-xs m-0">
                                Students: on the next screen choose <strong>Sign up with Google</strong> if you have
                                a Gmail account.
                            </p>)}
                    </div>));
    }

    if (isMobile) {
        return buttonElement;
    }
    else {
        return (
            <div className="sl-flex">
                {buttonElement}
            </div>);
    }
}