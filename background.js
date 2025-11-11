// Log a debug message when the service worker starts
console.log('WebP Converter service worker started.');

// --- Context Menu Setup ---
function setupContextMenu() {
    // Clear previous menus to avoid duplicates during development
    chrome.contextMenus.removeAll(() => {
        // Create a parent menu item that only shows up for images
        chrome.contextMenus.create({
            id: "webp-converter-parent",
            title: "Convert Image...",
            contexts: ["image"]
        });

        // Create the PNG submenu item
        chrome.contextMenus.create({
            id: "convert-to-png",
            title: "Save as PNG",
            parentId: "webp-converter-parent",
            contexts: ["image"]
        });

        // Create the JPEG submenu item
        chrome.contextMenus.create({
            id: "convert-to-jpeg",
            title: "Save as JPEG",
            parentId: "webp-converter-parent",
            contexts: ["image"]
        });
    });
}

// Set up the context menus when the extension is installed or updated
chrome.runtime.onInstalled.addListener(setupContextMenu);

// --- Conversion and Download Logic ---

/**
 * Fetches the image, converts it using a canvas, and initiates a download.
 * @param {string} url The source URL of the image.
 * @param {string} mimeType The target MIME type (e.g., 'image/png' or 'image/jpeg').
 * @param {string} extension The target file extension (e.g., 'png' or 'jpg').
 */
async function convertAndDownload(url, mimeType, extension) {
    console.log(`Attempting to convert and download: ${url} to ${extension}`);

    try {
        // 1. Fetch the image data
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch image: Status ${response.status}`);
        }
        const blob = await response.blob();
        
        // 2. Load the image into an ImageBitmap (Service Worker safe)
        const imageBitmap = await createImageBitmap(blob);

        // 3. Draw the image onto an OffscreenCanvas for conversion
        const canvas = new OffscreenCanvas(imageBitmap.width, imageBitmap.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imageBitmap, 0, 0);

        // 4. Get the converted Blob
        const convertedBlob = await canvas.convertToBlob({ type: mimeType, quality: 0.9 });
        
        // 5. FIX: Convert Blob to Data URL using FileReader (Service Worker safe)
        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error("Failed to convert blob to data URL."));
            reader.readAsDataURL(convertedBlob);
        });

        // 6. Generate a filename
        let filename = url.substring(url.lastIndexOf('/') + 1);
        // Clean up URL parameters and replace existing extension
        filename = filename.split('?')[0].replace(/\.(webp|png|jpe?g|gif|bmp)$/i, '');
        filename = `${filename || 'converted_image'}.${extension}`;
        
        // 7. Initiate the download with the Data URL
        chrome.downloads.download({
            url: dataUrl,
            filename: filename,
            saveAs: true // Prompt user to select save location and name
        });
        
        console.log(`Download initiated for ${filename}`);

    } catch (error) {
        // The console error message is here (check the Service Worker console)
        console.error("Conversion failed:", error.message, error);
        
        // Display an error message to the user via a notification
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icon48.png',
            title: 'WebP Converter Error',
            message: `Could not convert image. Error: ${error.message}. Check the Service Worker console for details.`,
            priority: 2
        });
    }
}

// --- Context Menu Click Listener ---
chrome.contextMenus.onClicked.addListener((info, tab) => {
    // Ensure the click was on an image
    if (info.mediaType === 'image' && info.srcUrl) {
        const url = info.srcUrl;
        
        if (info.menuItemId === 'convert-to-png') {
            convertAndDownload(url, 'image/png', 'png');
        } else if (info.menuItemId === 'convert-to-jpeg') {
            convertAndDownload(url, 'image/jpeg', 'jpg');
        }
    }
});