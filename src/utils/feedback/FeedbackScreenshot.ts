/**
 * The screenshots sent with Give feedback (the same approach as Study Hub's). A screenshot is drawn from the page itself (modern-screenshot, loaded
 * only when used), never from the screen: it shows biblequiz.com only and asks the browser for nothing. It is the part of the page on screen when
 * Take screenshot is pressed (many of the site's pages are long, and the person scrolls to what they mean to show), not the whole page. Nothing is drawn until the person presses Take
 * screenshot. Before drawing, every email address in the page's text and fields is replaced with "[email hidden]", and password and email fields and
 * anything marked data-report-redact are covered, in the copy that is drawn (never the page itself). An address is found within one run of text, so
 * one split across elements (a name and a domain in separate tags) is not; a screen that shows other people's addresses that way should mark them
 * data-report-redact. The feedback sheet (data-report-exclude), what isn't shown at all (display:none, a closed <details>) and what is scrolled out
 * of sight below a scrolling box (the sidebar) are left out, and pictures from another site are drawn blank rather than fetched again. Text put in
 * by CSS (::before, ::after) is not covered.
 *
 * A picture the person attaches is always drawn again, so only its pixels are sent (a phone photo's place, device and time never leave the device).
 */

export const redactSelector = 'input[type="password" i], input[type="email" i], input[inputmode="email" i], [data-report-redact]';
export const maxScreenshotBytes = 2 * 1024 * 1024;
export const sentImageTypes = ["image/png", "image/jpeg", "image/webp"];
/** The most pixels drawn: a long page is drawn smaller rather than refused. */
export const maxScreenshotPixels = 4_000_000;
export const emailPattern = /[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[A-Za-z]{2,}/g;
export const emailStandIn = "[email hidden]";

const blankImage = "data:image/png;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const maskColor = "#3d4451";
const attempts = [
    { scale: 1, quality: 0.85 },
    { scale: 0.75, quality: 0.7 },
    { scale: 0.5, quality: 0.6 },
];

function maskEmailText(root: Element): void {
    const doc = root.ownerDocument;
    if (!doc?.createTreeWalker) {
        return;
    }

    const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue && node.nodeValue.includes("@")) {
            node.nodeValue = node.nodeValue.replace(emailPattern, emailStandIn);
        }
    }

    for (const field of Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"))) {
        if (typeof field.value === "string" && field.value.includes("@")) {
            field.value = field.value.replace(emailPattern, emailStandIn);
            if (field.hasAttribute("value")) {
                field.setAttribute("value", field.value);
            }
        }
    }
}

/** Covers every redacted element in a copy of the page (the one about to be drawn), and every email address in its text. Returns how many it covered. */
export function maskClone(root: Node | null): number {
    if (!root || !(root as Element).querySelectorAll) {
        return 0;
    }

    const element = root as HTMLElement;
    maskEmailText(element);
    const found = Array.from(element.querySelectorAll<HTMLElement>(redactSelector));
    if (element.matches?.(redactSelector)) {
        found.unshift(element);
    }

    for (const covered of found) {
        if (covered.tagName === "INPUT" || covered.tagName === "TEXTAREA" || covered.tagName === "SELECT") {
            (covered as HTMLInputElement).value = "";
            covered.removeAttribute("value");
            covered.removeAttribute("placeholder");
            if (covered.tagName === "TEXTAREA") {
                covered.textContent = "";
            }
        }

        for (const inner of Array.from(covered.querySelectorAll<HTMLElement>("*"))) {
            inner.style.setProperty("visibility", "hidden", "important");
        }

        covered.style.setProperty("background", maskColor, "important");
        covered.style.setProperty("color", "transparent", "important");
        covered.style.setProperty("-webkit-text-fill-color", "transparent", "important");
        covered.style.setProperty("text-shadow", "none", "important");
        covered.setAttribute("data-report-masked", "");
    }

    return found.length;
}

function sameOrigin(url: string, win: Window): boolean {
    try {
        return new URL(url, win.location.href).origin === win.location.origin;
    }
    catch {
        return false;
    }
}

type DomToCanvas = (node: Node, options: Record<string, unknown>) => Promise<HTMLCanvasElement>;

const fixedAttribute = "data-feedback-fixed";

/**
 * Marks the elements fixed on screen (the header, the menu, the page's contents list) with where they are now, so the copy drawn can pin them there:
 * otherwise they are drawn where they would be at the top of the page, out of the picture. Returns what puts the page back.
 */
function markFixed(win: Window): () => void {
    const marked: HTMLElement[] = [];
    for (const element of Array.from(win.document.body.querySelectorAll<HTMLElement>("*"))) {
        if (win.getComputedStyle(element).position !== "fixed") {
            continue;
        }

        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
            continue;
        }

        element.setAttribute(fixedAttribute, `${rect.left + win.scrollX},${rect.top + win.scrollY},${rect.width},${rect.height}`);
        marked.push(element);
    }

    return () => marked.forEach(element => element.removeAttribute(fixedAttribute));
}

function pinFixed(root: Node): void {
    const element = root as HTMLElement;
    if (!element.querySelectorAll) {
        return;
    }

    for (const fixed of Array.from(element.querySelectorAll<HTMLElement>(`[${fixedAttribute}]`))) {
        const [left, top, width, height] = (fixed.getAttribute(fixedAttribute) ?? "").split(",").map(Number);
        fixed.style.setProperty("position", "absolute", "important");
        fixed.style.setProperty("left", `${left}px`, "important");
        fixed.style.setProperty("top", `${top}px`, "important");
        fixed.style.setProperty("width", `${width}px`, "important");
        fixed.style.setProperty("height", `${height}px`, "important");
        fixed.style.setProperty("right", "auto", "important");
        fixed.style.setProperty("bottom", "auto", "important");
        fixed.style.setProperty("margin", "0", "important");
    }
}

const inertCloningKey = "__feedbackInertCloning";

/** The page's own cloneNode while one or more screenshots are being drawn, and how many are. */
interface InertCloning {
    captures: number;
    original: Node["cloneNode"];
}

/**
 * Makes copies of the page's custom elements (Starlight's site-search, the site menu, tabs) inert while the page is drawn, and returns what puts
 * cloning back. modern-screenshot copies each element with cloneNode in the page's own document, and a copy of a defined custom element is built by
 * its constructor straight away, before any children are added: constructors that look up their children then throw (the "Unhandled Error" toast,
 * BibleQuiz.com#3019), and others add listeners to the window for a copy that is thrown away. A copy made in a document with no custom element
 * registry is never built, and the drawn copy is never added to the page, so it stays inert.
 *
 * Captures can overlap (two feedback windows share the page), so only the first one changes cloneNode, and only the last one to finish puts it back.
 */
function cloneCustomElementsInert(win: Window): () => void {
    const host = win as Window & { Node?: typeof Node; [inertCloningKey]?: InertCloning };
    const registry = win.customElements;
    const nodePrototype = host.Node?.prototype;
    if (!registry || !nodePrototype || !win.document.implementation?.createHTMLDocument) {
        return () => { };
    }

    const active = host[inertCloningKey];
    if (active) {
        active.captures++;
    }
    else {
        const inertDocument = win.document.implementation.createHTMLDocument("");
        const original = nodePrototype.cloneNode;
        nodePrototype.cloneNode = function (this: Node, deep?: boolean): Node {
            if (this.nodeType === 1 && registry.get((this as Element).localName)) {
                return inertDocument.importNode(this, deep);
            }

            return original.call(this, deep);
        };
        host[inertCloningKey] = { captures: 1, original };
    }

    let restored = false;
    return () => {
        const state = host[inertCloningKey];
        if (restored || !state) {
            return;
        }

        restored = true;
        state.captures--;
        if (state.captures === 0) {
            nodePrototype.cloneNode = state.original;
            delete host[inertCloningKey];
        }
    };
}

/**
 * Whether `node` shows on the page at all. What is under display:none, and the contents of a closed <details> (all but its summary), take no space and
 * show nothing, so they are left out of the copy: on most pages they are nearly all of it (the sidebar's closed groups), and copying them was most of
 * the time a screenshot took (BibleQuiz.com#3022).
 */
function isRendered(win: Window, node: Node): boolean {
    const parent = node.parentElement;
    if (parent?.localName === "details" && !(parent as HTMLDetailsElement).open && (node as Element).localName !== "summary") {
        return false;
    }

    return node.nodeType !== 1 || win.getComputedStyle(node as Element).display !== "none";
}

const startAligned = ["normal", "start", "flex-start", "stretch"];

/**
 * Whether taking away `parent`'s later children leaves its earlier ones where they are: true for plain block flow and for a flex column (or row) laid
 * out from the start, not reversed. Not for grid (a later item can size the tracks), multi-column layout (the columns re-balance), or a parent that
 * floats or is taken out of the flow (its width can come from its widest child).
 */
function laterChildrenMoveNothing(win: Window, parent: Element): boolean {
    const style = win.getComputedStyle(parent);
    if (style.float !== "none" || /absolute|fixed/.test(style.position) || (style.columnCount !== "auto" && style.columnCount !== "1")) {
        return false;
    }

    if (style.display === "flex") {
        return !style.flexDirection.endsWith("reverse") && !style.flexWrap.endsWith("reverse")
            && startAligned.includes(style.justifyContent) && startAligned.includes(style.alignContent);
    }

    return ["block", "flow-root", "list-item"].includes(style.display);
}

/**
 * Whether a computed `transform` moves an element away from its place (a translation), which could bring it into sight. A rotation or scale in place
 * (the sidebar's group arrows) doesn't. Unreadable transforms count as moving.
 */
function movedByTransform(win: Window, transform: string): boolean {
    if (transform === "none") {
        return false;
    }

    try {
        const matrix = new (win as Window & typeof globalThis).DOMMatrixReadOnly(transform);
        return matrix.m41 !== 0 || matrix.m42 !== 0;
    }
    catch {
        return true;
    }
}

/**
 * The elements scrolled out of sight below a scrolling box inside the page (the sidebar's open groups), which the copy can leave out, where
 * laterChildrenMoveNothing says that moves nothing that is shown. Kept anyway: positioned elements (sticky, absolute, fixed), elements a transform
 * moves (movedByTransform) and whatever holds one, since they can show up away from their place, and anything in a table (a row further down can change the widths of the columns
 * shown). Only boxes inside the body are looked at, not the document's own scroll.
 */
function scrolledOutOfView(win: Window): Set<Element> {
    const out = new Set<Element>();
    for (const box of Array.from(win.document.body.querySelectorAll<HTMLElement>("*"))) {
        if (!/(auto|scroll)/.test(win.getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight) {
            continue;
        }

        const bottom = box.getBoundingClientRect().bottom;
        const keep = new Set<Element>();
        for (const inner of Array.from(box.querySelectorAll("*"))) {
            const style = win.getComputedStyle(inner);
            if (/(sticky|absolute|fixed)/.test(style.position) || movedByTransform(win, style.transform)) {
                for (let element: Element | null = inner; element && element !== box; element = element.parentElement) {
                    keep.add(element);
                }
            }
        }

        const leaveOut = (parent: Element): void => {
            const mayLeaveOut = laterChildrenMoveNothing(win, parent);
            for (const child of Array.from(parent.children)) {
                if (child.closest("table")) {
                    continue;
                }

                if (keep.has(child) || !mayLeaveOut) {
                    leaveOut(child);
                }
                else if (child.getBoundingClientRect().top >= bottom) {
                    out.add(child);
                }
                else {
                    leaveOut(child);
                }
            }
        };
        leaveOut(box);
    }

    return out;
}

/** The options given to modern-screenshot for `win`, at `scale` and `quality`, leaving out `hidden` (from scrolledOutOfView). */
export function screenshotOptions(win: Window, scale: number, quality: number, type: string, hidden: ReadonlySet<Element> = new Set()): Record<string, unknown> {
    return {
        scale,
        quality,
        type,
        backgroundColor: win.getComputedStyle?.(win.document.body)?.backgroundColor || "#ffffff",
        filter: (node: Node) =>
            !(node.nodeType === 1 && ((node as Element).hasAttribute("data-report-exclude") || hidden.has(node as Element))) && isRendered(win, node),
        onCloneNode: (cloned: Node) => {
            pinFixed(cloned);
            maskClone(cloned);
        },
        fetchFn: async (url: string) => (url.startsWith("data:") || sameOrigin(url, win) ? false : blankImage),
        features: { restoreScrollPosition: true },
        // How long the drawn page may take to load as a picture, once the page has been copied. Past it, modern-screenshot draws nothing (see
        // isBlank). Copying takes a second or a few, so this leaves room inside the form's 30 seconds for the whole capture; a capture that still runs
        // past 30 seconds is reported by the form as the main window having gone.
        timeout: 20000,
    };
}

/**
 * Whether every pixel of `canvas` is the same colour. modern-screenshot gives no error when the drawn page fails to load as a picture, or takes longer
 * than its timeout: it hands back a canvas holding only the background colour, which was sent as a white picture (BibleQuiz.com#3022). Pixels that
 * can't be read are taken as drawn.
 */
export function isBlank(canvas: HTMLCanvasElement): boolean {
    if (canvas.width === 0 || canvas.height === 0) {
        return true;
    }

    const drawing = canvas.getContext("2d");
    if (!drawing) {
        return false;
    }

    let pixels: Uint32Array;
    try {
        pixels = new Uint32Array(drawing.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    }
    catch {
        return false;
    }

    const first = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
        if (pixels[i] !== first) {
            return false;
        }
    }

    return true;
}

/** `canvas` drawn again at `scale` of its size. */
function scaled(canvas: HTMLCanvasElement, scale: number): HTMLCanvasElement {
    if (scale === 1) {
        return canvas;
    }

    const smaller = canvas.ownerDocument.createElement("canvas");
    smaller.width = Math.max(1, Math.round(canvas.width * scale));
    smaller.height = Math.max(1, Math.round(canvas.height * scale));
    smaller.getContext("2d")?.drawImage(canvas, 0, 0, smaller.width, smaller.height);
    return smaller;
}

/**
 * The part of the page on screen as an image Blob, sent smaller and then at a lower quality when it would be too big to send. Null when it is still too
 * big. Throws when the page couldn't be drawn (the form then says so), rather than giving a blank picture. `render` is modern-screenshot's domToCanvas
 * (a test passes its own).
 */
export async function captureScreenshot(win: Window = window, render: DomToCanvas | null = null): Promise<Blob | null> {
    const domToCanvas: DomToCanvas = render ?? ((await import("modern-screenshot")).domToCanvas as unknown as DomToCanvas);
    const root = win.document.documentElement;
    const width = Math.max(1, win.innerWidth || root.clientWidth || 1);
    const height = Math.max(1, win.innerHeight || root.clientHeight || 1);
    const fit = Math.min(1, Math.sqrt(maxScreenshotPixels / (width * height)));
    // The page is drawn at the size of the window, where it is scrolled to (modern-screenshot keeps the scroll), so the picture is what is on screen.
    // It is drawn once; a smaller picture is made from that drawing rather than by drawing the page again.
    const onScreen = { width, height };
    const unmark = markFixed(win);
    const restoreCloning = cloneCustomElementsInert(win);
    let canvas: HTMLCanvasElement;
    try {
        canvas = await domToCanvas(root, { ...screenshotOptions(win, fit, attempts[0].quality, "image/webp", scrolledOutOfView(win)), ...onScreen });
    }
    finally {
        restoreCloning();
        unmark();
    }

    if (isBlank(canvas)) {
        throw new Error("The page couldn't be drawn.");
    }

    for (const attempt of attempts) {
        const picture = scaled(canvas, attempt.scale);
        const blob = await new Promise<Blob | null>(resolve => picture.toBlob(resolve, "image/webp", attempt.quality));
        if (blob && blob.size > 0 && blob.size <= maxScreenshotBytes) {
            return blob;
        }
    }

    return null;
}

/**
 * A picture the person attached, always drawn again (as WebP, or as JPEG where the browser can't write WebP: Safari, so every iPhone, would otherwise
 * give a PNG too big to send), smaller and at a lower quality until it fits. Null when it can't be read as a picture or made small enough.
 */
export async function fitImage(win: Window, blob: Blob): Promise<Blob | null> {
    if (typeof win.createImageBitmap !== "function") {
        return null;
    }

    let bitmap: ImageBitmap;
    try {
        bitmap = await win.createImageBitmap(blob);
    }
    catch {
        return null;
    }

    try {
        const fit = Math.min(1, Math.sqrt(maxScreenshotPixels / Math.max(1, bitmap.width * bitmap.height)));
        for (const attempt of attempts) {
            const canvas = win.document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * fit * attempt.scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * fit * attempt.scale));
            const drawing = canvas.getContext("2d");
            if (!drawing) {
                return null;
            }

            // On white, so a transparent picture isn't black as a JPEG.
            drawing.fillStyle = "#ffffff";
            drawing.fillRect(0, 0, canvas.width, canvas.height);
            drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const encode = (type: string) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, attempt.quality));
            let drawn = await encode("image/webp");
            if (drawn && drawn.type !== "image/webp") {
                drawn = await encode("image/jpeg");
            }

            if (drawn && drawn.size > 0 && drawn.size <= maxScreenshotBytes && sentImageTypes.includes(drawn.type)) {
                return drawn;
            }
        }

        return null;
    }
    finally {
        bitmap.close?.();
    }
}
