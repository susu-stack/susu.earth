# Susu 蘇子誠 · Website

Open `index.html` for the portfolio and `studio.html` for the editor. Keep the files and the `assets` folder together after unzipping. The site works without a build step.

## Add a work and its documentation

1. Open `studio.html` and choose **Works**, then **Add work**. Enter the title, year, medium and description. Works are shown in the order in Studio. Use **Move up** or **Move down** to adjust the order.
2. Under **Exhibitions**, add or edit the source exhibition with its venue, dates, credits and links. Under **Gallery**, upload the installation photos or enter their URLs. Use captions to identify views, details and photographer credits.
3. Return to the work and choose **Add group**. Select an exhibition and use its whole gallery or check the individual images that belong to the work. Add a group title and material details for each component of a multi-part installation. Exhibition and screening information appears in the compact summary next to each work’s title and description; documentation follows in the order set in Works. Exhibition names, venues and years appear under the images, not as gallery headings. Exhibitions or screenings without selected documentation are listed in the summary only. Use a group with Choose individual items and no checked images to retain an exhibition record without showing its photos. For video stills or other standalone documentation, add a group with no exhibition. Use **Preview work** to check the layout.
4. In Chrome, **Save to site folder** writes `content.js` and new media to the selected checkout. In other browsers, choose **Download update**, unzip it, and merge its contents into the checkout.
5. Commit the changed `content.js` and any new files under `assets/uploads/` to the GitHub Pages publishing branch. Browser drafts and downloaded updates only affect the live site after that commit deploys.

Set **Image layout** inside each group to choose balanced automatic pairs, one, two or three columns, or a large first image. All rows use matched image heights and their natural aspect ratios, with consistent spacing and captions aligned beneath each image; incomplete rows are centred. For a group using **Choose individual items**, use **Move up** and **Move down** beside the checked images to set their order. Phones show the images in one column. A multi-part work with one exhibition still uses that exhibition for its subtitle. Edit **Work subtitle** to choose different wording.

Use **Text alignment** and **Image alignment** in a group to position the heading and description independently from the gallery. **Spacing between groups** changes the gap before the group when it follows another installation in the same exhibition.

## Change the homepage

Under **Appearance**, set **Homepage feature** to Single looping video or Slideshow. Single video uses the first video in Homepage slides without deleting the remaining slides. Use **Homepage video zoom** (45–100%) to reduce the original fill crop; the video stays centred in the same footprint and the rounded feather follows its visible edges. Adjust **Homepage edge feather** independently. Choose **Homepage slides** to add or reorder images and video. You can reuse a gallery item, upload a file, or enter a direct file URL. MP4 and WebM files can play in the slideshow. For videos, add a poster image if available. Set the time on screen for images. Videos can play in full or use a maximum duration, and fill the frame by default. Use **Video framing** to show the whole video if you want to keep the edges. Use **Link to a work** to choose where the slide caption leads.

In slideshow mode, visitors can click the artwork to advance, use the left and right arrow keys while focused on the slideshow, or swipe on a touchscreen. Single-video mode loops the full video with no slideshow count or navigation. There is no visible pause button; keyboard focus temporarily pauses automatic rotation, which resumes when focus leaves. Videos play muted on the homepage and have playback controls in exhibition galleries. If a browser blocks autoplay, a Play video button appears. Autoplay respects the visitor’s reduced-motion setting.

## Edit About

Open **About** in the editor to edit the biography, CV, links, contact information (email, Instagram and other links), and selected press. The top navigation CV link uses the About link labelled CV. Contact information appears alongside the About links on the public page. Use **Save to site folder** or **Download update** when ready.

## Add writing

**Writing** appears below Works on the homepage. The list opens a separate reader page for each entry. In **Studio → Writing**, add a title and optional date, publication credit, publication website link, or summary. The publication website link is displayed above the document reader.

For a copy-resistant document reader:

1. Export the original PDF to numbered PNG or JPEG page images. Keep the PDF outside the public site folder. For example, with Ghostscript on macOS, run this in a temporary folder:
   ```sh
   gs -dSAFER -dBATCH -dNOPAUSE -dUseCropBox -sDEVICE=png16m -r220 -dTextAlphaBits=4 -dGraphicsAlphaBits=4 -sOutputFile="page-%03d.png" "your-writing.pdf"
   ```
2. Use **Choose page images** to select all the images together. The editor sorts numbered filenames naturally (page 1, 2, 3, …). The button can also replace the complete document. Use **Preview Writing** to open the archive and click the entry to test its reader.
3. Save to the site folder or download the update, then publish the updated `content.js` and the new image files. Keep the `assets/writing/` directory for the existing documents.

The reader shows one raster page at a time, with page navigation and zoom. The writing itself has no selectable text layer, PDF download link, or print control. This deters ordinary copying but cannot prevent screenshots, image retrieval or OCR; it also does not provide screen-readable document text. For writing without a document reader, use the optional external article link or openly selectable text fields. Never put the original PDF on the public site for a protected reader.

## Appearance and image viewer

Open **Appearance** in the editor to edit the header and footer name, decide whether to display 作品 beside Works, and choose the page background, fonts, and text sizes. **Slideshow edge feather** adjusts the soft, rounded-edge fade from 0 (sharp edge) to 180 px, with a live image preview; the fade automatically blends into your selected background colour. Leave **Chinese site name** blank to display a single name. The sample updates as you edit. Use **Preview website** to see the changes across the actual pages. System font options are available offline. Google Fonts options load when the browser can reach Google Fonts.

Click any exhibition photograph to open the image viewer. The viewer supports zoom, previous and next, and closing with Escape.

## First deployment

Merge the contents of this folder into the root of [susu-stack/susu.earth](https://github.com/susu-stack/susu.earth). The redesigned `index.html` replaces the existing version and uses `portfolio.css` (a new filename to avoid stale browser caches), and `mobile.html` redirects old mobile links to the new responsive homepage. Keep the repository’s `CNAME` and the standalone `the-calm-wind-shapes-the-boat/` artwork directory. The redesigned site includes optimized copies of the media it uses in `assets/`.

Publish `assets/` and all website scripts, including `works-data.js`, alongside `index.html`, preserving filename case. After adding local media in the editor, commit any new files in `assets/uploads/` together with the updated `content.js`. External image and video links should use public HTTPS URLs to the media files.

Open `studio.html` locally or at `/studio.html` after deployment. The editor has no GitHub credentials or publishing access. It stores drafts in the current browser and exports the files that you commit.
