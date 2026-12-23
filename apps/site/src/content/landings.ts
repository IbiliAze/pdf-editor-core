////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { TASK_PATHS, TASKS, type Task } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HOME_PATH } from '../site';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The pages a search can land on: the home page and one for each task, with the words of 0.x, which are what they are found
 * by. A line that names a button of the editor, or says what we store, is changed when that is.
 */
export interface Landing {
  readonly path: string;
  /** What the editor is opened for. The home page leaves it to the visitor. */
  readonly task?: Task;
  /** What other pages call it when they link here. */
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly heading: string;
  readonly intro: string;
  /** What the drop zone asks for. */
  readonly opening: string;
  /** What the product does, on the home page; how it is done, step by step, on the others. */
  readonly points: readonly string[];
  readonly questions: readonly Question[];
}

export interface Question {
  readonly question: string;
  readonly answer: string;
}

const IS_IT_UPLOADED: Question = {
  question: 'Is my PDF uploaded?',
  answer:
    'No. The file is opened, edited and written by code running in your browser: no bytes, text or form values from it are sent to us. If you have an account we store your email address, a hash of your password, your news preference, where you signed up from, dates and times, and the file name, page count and size of each download. Our servers also keep request logs, and count requests by IP address for up to about two hours, to limit repeated attempts. You can delete the account whenever you like.',
};

const IS_IT_FREE: Question = {
  question: 'Is it really free?',
  answer:
    'Yes. There are no paid tiers, no watermarks and no page limits. Downloading needs a free account with a confirmed email address, which is how the tool pays for itself: it introduces people to Eight Mile, the studio that built it.',
};

export const HOME: Landing = {
  path: HOME_PATH,
  label: 'PDF editor',
  title: 'Eight Mile PDF – free PDF editor that runs in your browser',
  description: 'Edit text, fill forms, sign, redact, reorder pages and merge PDFs in your browser. Nothing is uploaded. Free, from Eight Mile.',
  heading: 'A free PDF editor that never uploads your file',
  intro:
    'Open a PDF and edit it here, in your browser. The file stays on your computer from start to finish: its contents are never sent to a server. Edit text, fill and sign forms, redact, rearrange pages and merge documents, then download the result.',
  opening: 'Open a PDF to start editing',
  points: [
    'Edit text in the original font, on the original baseline',
    'Fill forms, keep them fillable or flatten them',
    'Sign by drawing, typing or uploading a photo',
    'Redact: what you mark is removed from the file, not just covered',
    'Reorder, rotate, insert, extract and split pages',
    'Merge PDFs, add watermarks, page numbers and passwords',
    'Recognise the text of a scan, so that it can be searched and redacted',
    'Compare two versions, and see what changed',
    'Comment, highlight and reply, or build a form for others to fill in',
  ],
  questions: [
    IS_IT_UPLOADED,
    IS_IT_FREE,
    {
      question: 'Can I edit the existing text, not just add text on top?',
      answer:
        'Yes. Click any line and rewrite it. The replacement is drawn in the typeface the document embedded whenever that font can render it, on the same baseline and at the same angle, so an edit is usually indistinguishable from the original. Switch to Edit paragraph to rewrite a whole block; it re-wraps inside the original column.',
    },
    {
      question: 'What if I close the tab by mistake?',
      answer:
        'The editor keeps the documents you work on in your browser, on this device, so you can go on where you left off. They are listed under Recent documents, where you can remove them or turn this off. They are never sent to us. Password-protected files and very large ones are not kept.',
    },
    {
      question: 'Does it work on a phone or tablet?',
      answer: 'Yes. It is a web page, so it runs in Safari, Chrome, Firefox and Edge on desktop and mobile. Nothing is installed.',
    },
    {
      question: 'Can I open a password-protected PDF?',
      answer:
        'Yes. Enter the password when asked. It is used in your browser to decrypt the file and is never sent anywhere. You can also set a password on the file you download.',
    },
    {
      question: 'Who makes this?',
      answer:
        'Eight Mile, a studio that designs websites and builds web apps and SaaS products for businesses. The editor is free because it is how people find us.',
    },
  ],
};

const PAGES: Record<Task, Omit<Landing, 'path' | 'task'>> = {
  'edit-text': {
    label: 'Edit PDF text',
    title: 'Edit text in a PDF online, free and without uploading it',
    description: 'Click any line in a PDF and rewrite it in the original font. Runs in your browser, nothing is uploaded. Free, no watermark.',
    heading: 'Edit the text in a PDF, in the original font',
    intro:
      'Most free tools let you paste a text box over a PDF. This one rewrites the line itself: click it, type, and the replacement is drawn with the font the document already uses, on the same baseline, at the same size and angle. Change a date, a name or a price and the page looks untouched.',
    opening: 'Open a PDF to edit its text',
    points: [
      'Open the PDF. Choose it above or drop the file onto the page.',
      'Click the line you want to change and type. Click into the middle of a line to change a single word.',
      'Choose Edit paragraph to rewrite a whole block; it re-wraps inside the original column width.',
      'Download PDF. The file is written in your browser.',
    ],
    questions: [
      {
        question: 'Will the new text match the original font?',
        answer:
          'When the document embeds the font and that font can render what you typed, yes: the editor reuses it. Otherwise it falls back to a bundled family chosen to match, such as Arimo for Arial and Helvetica or Tinos for Times, with the same character widths so the line keeps its length.',
      },
      {
        question: 'Is the old text still in the file?',
        answer:
          'Yes. A text edit covers the old run and draws the new one, which is how every PDF editor works without rebuilding the page. If the old text must be gone for good, use Redact, which removes it from the file.',
      },
      {
        question: 'Can I edit rotated or very small text?',
        answer: 'Yes. Rotated, angled and small runs are all editable, and the replacement keeps the original angle.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  'fill-form': {
    label: 'Fill a PDF form',
    title: 'Fill in a PDF form online, free, and keep it fillable',
    description: 'Fillable fields become real inputs. Type, tick, choose, then download a form that is still fillable or flattened. Nothing is uploaded.',
    heading: 'Fill in a PDF form without printing it',
    intro:
      'Open the form and its fields are detected and turned into real inputs: text boxes, tick boxes, radio buttons and drop-downs. Fill them in, sign if you need to, and download. The result keeps the document’s own form, so whoever receives it can still edit the fields, or you can flatten it so they cannot. Merging, removing pages, adding a blank page or redacting writes a new file, in which fields may not stay fillable.',
    opening: 'Open a PDF form to fill it in',
    points: [
      'Open the form. Fields appear as inputs over the page.',
      'Type into the fields, tick the boxes and pick from the drop-downs.',
      'Add a signature with Sign if the form asks for one.',
      'Download PDF. Tick Flatten form fields in the download dialog to lock the answers in.',
    ],
    questions: [
      {
        question: 'What if the form has no fillable fields?',
        answer:
          'Use Add text to place a text box wherever an answer goes, and Sign for the signature line. Scanned forms work the same way. If others have to fill it in too, put real fields on it with Form field.',
      },
      {
        question: 'What does flattening do?',
        answer:
          'It paints the answers onto the page and removes the fields, so the form can no longer be edited. Leave the box unticked to keep the fields live.',
      },
      {
        question: 'Are my answers uploaded?',
        answer: 'No. Form values are part of the document and stay in your browser like everything else in the file.',
      },
      IS_IT_FREE,
    ],
  },
  sign: {
    label: 'Sign a PDF',
    title: 'Sign a PDF online for free: draw, type or upload your signature',
    description: 'Place a drawn, typed or photographed signature on any PDF in your browser. Nothing is uploaded, no account with a signing service needed.',
    heading: 'Sign a PDF without a signing service',
    intro:
      'Click where the signature goes, then draw it with a mouse or finger, type it in a script face, or upload a photo of your signature on paper and the background is removed. Signatures are remembered in your browser for next time. The file never leaves your computer.',
    opening: 'Open a PDF to sign it',
    points: [
      'Open the PDF and choose Sign.',
      'Click where the signature belongs.',
      'Draw it, type it, or upload a photo. Drag the corners to size it.',
      'Download PDF.',
    ],
    questions: [
      {
        question: 'Is this a legally binding e-signature?',
        answer:
          'It places an image of your signature on the document, the same as signing a printed copy and scanning it. It does not add a cryptographic certificate or an audit trail. For contracts that require a certified signature, use a signing service.',
      },
      {
        question: 'Can I sign on my phone?',
        answer: 'Yes. Drawing with a finger works well on a touch screen.',
      },
      {
        question: 'Where is my signature stored?',
        answer: 'In your browser only, so it can be reused. It is never sent to us.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  redact: {
    label: 'Redact a PDF',
    title: 'Redact a PDF properly, free and in your browser',
    description:
      'True redaction: the marked content is removed from the file, not hidden under a box. Find and redact every match at once. Nothing is uploaded.',
    heading: 'Redact a PDF so the content is actually gone',
    intro:
      'Drawing a black box over text hides it on screen and leaves it in the file, where it can still be selected, searched and copied. Redact here removes it: the page is rendered to an image with the marked areas painted out and written into a new file, so what was under the marks is not in it. Find marks every occurrence it can read of a name or number in one go; check the download for anything it could not.',
    opening: 'Open a PDF to redact it',
    points: [
      'Open the PDF and choose Redact.',
      'Drag over what must go. Use Find to mark every match of a word at once.',
      'Download PDF. Redacted pages are rebuilt without the content.',
      'Check the download: the redacted words are gone from search and copy.',
    ],
    questions: [
      {
        question: 'How is this different from a black rectangle?',
        answer:
          'A rectangle sits on top of the content, which stays in the file. Redaction renders the page without it. After redacting, what you marked cannot be found by search, copied or recovered by removing a layer. It does not remove the same words anywhere you did not mark.',
      },
      {
        question: 'Can it find names, email addresses and phone numbers for me?',
        answer:
          'Find looks for any word, and for email addresses, phone numbers, card numbers, IBANs and National Insurance numbers. It shows what it found before anything is marked. It reads text and the answers in a form, and no pictures: use Recognise text on a scan first. It misses what is written in an unusual way, so read the pages yourself as well.',
      },
      {
        question: 'What is the catch?',
        answer:
          'A redacted page becomes an image, so its remaining text is no longer selectable. Other pages keep their text, but the download is a new file: its form fields may not stay fillable, and the bookmarks that came with it, links to a redacted page, attachments and document properties are left behind.',
      },
      {
        question: 'Is the redacted document sent anywhere?',
        answer: 'No. Redaction happens in your browser, which is the point: a document that needs redacting is exactly the document you should not upload.',
      },
      IS_IT_FREE,
    ],
  },
  merge: {
    label: 'Merge PDFs',
    title: 'Merge PDFs online for free, without uploading them',
    description: 'Combine PDFs, reorder pages by dragging, rotate, delete, extract and split. Runs in your browser, nothing is uploaded.',
    heading: 'Merge PDFs and put the pages in order',
    intro:
      'Open the first file, insert the others where they belong, then drag the thumbnails into the order you want. Rotate, duplicate or delete pages, extract a selection as its own file, or split by page ranges. Everything happens in your browser.',
    opening: 'Open the first PDF to merge',
    points: [
      'Open the first PDF, then open Pages.',
      'Choose Insert PDF to add another file at the selected page.',
      'Drag thumbnails to reorder. Rotate, duplicate or delete as needed.',
      'Download PDF, or use Extract and Split for separate files.',
    ],
    questions: [
      {
        question: 'Is there a limit on file size or page count?',
        answer: 'Only what your browser can hold in memory. Documents of a few hundred pages are fine on an ordinary laptop.',
      },
      {
        question: 'Do forms and bookmarks survive a merge?',
        answer:
          'Bookmarks do, and you can change them or add your own. Forms may not: a merged document is written as a new file, so do not expect fields to stay fillable, and attachments and document properties are not kept.',
      },
      {
        question: 'Can I split one PDF into several?',
        answer: 'Yes. Split takes page ranges and downloads each as its own file. Extract downloads the selected pages as one file.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  compress: {
    label: 'Compress a PDF',
    title: 'Compress a PDF online for free, without uploading it',
    description:
      'Make a PDF smaller for email or a web form. Its pictures are made lighter and its words stay sharp. Runs in your browser, nothing is uploaded.',
    heading: 'Make a PDF smaller, on your own computer',
    intro:
      'A PDF is mostly large because of the pictures in it. Choose how far to go, and the editor makes them lighter and leaves the words as sharp as they were. When it is done it says how large the file was and how large it is now. The work happens in your browser, so a large file has no upload to wait for.',
    opening: 'Open a PDF to make it smaller',
    points: [
      'Open the PDF. The download dialog opens with it.',
      'Under Make the file smaller, choose a little, medium or a lot.',
      'Choose Download. A file with many pictures takes a moment, and you can go on working in it.',
      'Read how large it is now. If the pictures are too coarse, download it again with less.',
    ],
    questions: [
      {
        question: 'How much smaller will it be?',
        answer:
          'That depends on what is in it. A scan or a brochure with large photographs can become a fraction of its size. A letter that is only words is small already, and there may be nothing to gain. The editor tells you both sizes, and says so when there was nothing to gain.',
      },
      {
        question: 'Will it look worse?',
        answer:
          'Words and drawn lines stay exactly as they are. Pictures lose detail: hardly any with a little, and enough to see when you zoom in with a lot. A page that was scanned is one picture, so its words are part of that picture.',
      },
      {
        question: 'Is there a limit on the size?',
        answer: 'Only what your browser can hold in memory. A file of a hundred megabytes is fine on an ordinary laptop, and may be too much for a phone.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  convert: {
    label: 'PDF to JPG',
    title: 'PDF to JPG or PNG online, free and without uploading it',
    description:
      'Save the pages of a PDF as JPG or PNG pictures, or take out its text and tables. Runs in your browser, nothing is uploaded. Free, no watermark.',
    heading: 'Turn the pages of a PDF into pictures',
    intro:
      'Save one page, some or all of them as JPG or PNG, as fine as you need. The pictures show the document as it is in the editor, with what you changed, signed or redacted in it. The same dialog saves the words as plain text or Markdown, and the tables for a spreadsheet.',
    opening: 'Open a PDF to save it as pictures',
    points: [
      'Open the PDF. The download dialog opens with it.',
      'Under Kind of file, choose Pictures (JPEG) or Pictures (PNG).',
      'Choose the pages and how fine the pictures should be.',
      'Choose Download. Several pages come in one zip file.',
    ],
    questions: [
      {
        question: 'Should I choose JPG or PNG?',
        answer:
          'JPG makes smaller files and suits scans and photographs. PNG keeps the edges of letters and lines sharp, which suits text and drawings, and its files are larger.',
      },
      {
        question: 'Can I get the text or the tables instead?',
        answer:
          'Yes. Under Kind of file, choose Plain text, Markdown or Tables (CSV). A PDF does not say where its headings and tables are, so they are found by how the page looks: read the result through, and check the figures. A scan has no text until you use Recognise text.',
      },
      {
        question: 'What about the pages I redacted?',
        answer: 'What is under a redaction is in none of these files. The words anywhere you did not mark are, so check the download.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  ocr: {
    label: 'OCR a scan',
    title: 'OCR a scanned PDF for free, without uploading it',
    description:
      'Recognise the words in a scan or a photo, so that you can search, select, copy and redact them. It runs in your browser: no page is uploaded.',
    heading: 'Make a scanned PDF searchable',
    intro:
      'A scan is a picture of its words, so nothing in it can be searched, selected or copied. The editor reads the words and puts them behind the picture, where they belong. The page looks the same, and its words can be used. Most tools send your scan to a server for this. Here it is read in your browser.',
    opening: 'Open a scanned PDF to recognise its text',
    points: [
      'Open the scan. The editor finds the pages that have no text.',
      'Choose the language of the words, then Recognise.',
      'Wait a few seconds for each page. You can work in the document meanwhile.',
      'Use Find, copy or Redact, or download a PDF that can be searched.',
    ],
    questions: [
      {
        question: 'How well does it read?',
        answer:
          'A clean scan of printed text is read well. Handwriting, faint copies and photos taken at an angle are read badly or not at all. The editor says how sure it was of each page. Read through anything that matters.',
      },
      {
        question: 'Which languages can it read?',
        answer:
          'English, Dutch, French, German, Italian, Polish, Portuguese and Spanish. The first time you use one, your browser loads a few megabytes from this site.',
      },
      {
        question: 'Can I redact a scan with it?',
        answer:
          'Yes. Once a page has been read, Find can mark every word it recognised. A word that was missed or misread is not found, so look through the pages yourself and mark those by hand. Handwriting and ornate letters can reach a little beyond their box, so look at the redacted page before you send it. A redacted page is saved as a picture without the recognised words.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  compare: {
    label: 'Compare PDFs',
    title: 'Compare two PDFs online for free and see what changed',
    description:
      'Put two versions of a PDF side by side or over each other, with a list of what changed. Runs in your browser, neither file is uploaded. Free.',
    heading: 'See what changed between two PDFs',
    intro:
      'Somebody sends back a contract and says that only the date is different. Open your version, choose theirs, and read a list of every change that was found: words that were added, taken out or altered, pages that moved, and places that look different. Choose one to see it in both documents.',
    opening: 'Open the first PDF to compare',
    points: [
      'Open the first PDF, then choose the one to compare it with.',
      'Go through the list. Each change shows its place in both documents.',
      'Look at the pages side by side, or overlaid in two colours.',
      'Close the comparison. Your document is as it was.',
    ],
    questions: [
      {
        question: 'What if a page was added in the middle?',
        answer:
          'Pages are paired by what is on them and not by their number. One that was added, removed or moved is listed as that, and the pages after it are still compared with the right ones.',
      },
      {
        question: 'Does it work with scans?',
        answer:
          'A page without text is compared as a picture only, and the list says so. Two scans of the same paper always differ a little, so this works best with PDFs that have text.',
      },
      {
        question: 'Can I rely on it?',
        answer:
          'It is a help in reading and no substitute for it. It compares what is seen on the pages, and not links, bookmarks, attached files, the words in comments, or a space more or less between words. A place that you redacted is named and not compared. It says which pages it could not compare in full. Before you sign something, read it.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  comment: {
    label: 'Annotate a PDF',
    title: 'Annotate a PDF online: comment, highlight and reply, free',
    description:
      'Highlight, underline, strike out and comment on a PDF, and answer the comments that are in it. Runs in your browser, nothing is uploaded. Free.',
    heading: 'Comment on a PDF, and answer the comments in it',
    intro:
      'Highlight a line, strike out a word or leave a note, and say what you mean by it. The comments that a PDF brings along are listed by page, with who wrote them and what was answered. Reply, resolve what is settled, and send it back: the comments are written the way other PDF programs read them.',
    opening: 'Open a PDF to comment on it',
    points: [
      'Open the PDF. The Comments panel lists what is in it already.',
      'Choose Highlight or Note, and mark the place.',
      'Write your comment. Reply to others, and resolve what is settled.',
      'Download PDF and send it on.',
    ],
    questions: [
      {
        question: 'Will other people see my comments in their program?',
        answer: 'Yes. They are saved as ordinary PDF comments, as other PDF programs write and read them. A few programs show the comments and not the replies to them.',
      },
      {
        question: 'Whose name is on them?',
        answer:
          'The one you type the first time you comment. It is kept in your browser and written into the file with each comment, so that others know who said it. It is not sent to us.',
      },
      {
        question: 'Can I send the document without the comments?',
        answer: 'Yes. The download dialog can leave them out.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  'create-form': {
    label: 'Create a PDF form',
    title: 'Create a fillable PDF form online, free and without uploading',
    description: 'Put text fields, tick boxes, choices, dates and signature boxes on any PDF, and send it as a form people can fill in. Nothing is uploaded.',
    heading: 'Turn any PDF into a form people can fill in',
    intro:
      'Take the form you already have as a document and put real fields on it: text, tick boxes, radio buttons, dropdowns, dates and a box to sign in. Whoever gets it types straight into it, in the PDF program they have. You can add fields to a form that has some already as well.',
    opening: 'Open a PDF to put fields on it',
    points: [
      'Open the PDF. The Form field tool is ready.',
      'Choose a kind of field, then click where it goes, or drag to size it.',
      'Under Style, name it, say what it is for and whether it has to be filled in.',
      'Download PDF. The fields can be filled in by whoever receives it.',
    ],
    questions: [
      {
        question: 'Where can people fill it in?',
        answer: 'In the programs people have for PDFs, such as Adobe Acrobat, Preview on a Mac and web browsers, and in this editor.',
      },
      {
        question: 'Do I get the answers back?',
        answer: 'Not from us: the form is a file, and we never see it. People fill it in, save it and send it to you, as they would with any other PDF.',
      },
      {
        question: 'Is the signature box a digital signature?',
        answer:
          'It is an empty signature field. Somebody with a program that signs digitally can sign in it. Others can put a picture of their signature there with Sign.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
  crop: {
    label: 'Crop a PDF',
    title: 'Crop PDF pages online for free, without uploading them',
    description: 'Cut wide margins or a black edge off the pages of a PDF. Drag a frame, and use it for one page or for all. Nothing is uploaded. Free.',
    heading: 'Crop the pages of a PDF',
    intro:
      'Drag a frame around what should stay, on one page or for all of them at once. It is a quick way to lose wide margins before you read on a small screen, or the dark edge of a scan. The text stays text.',
    opening: 'Open a PDF to crop it',
    points: ['Open the PDF. The Crop tool is ready.', 'Drag a frame around the part that should stay.', 'Choose the pages it is for.', 'Download PDF.'],
    questions: [
      {
        question: 'Is what I cropped gone from the file?',
        answer:
          'No. Cropping hides it, in this editor and in every other, and somebody who knows how can bring it back. If it must be gone, mark it with Redact instead.',
      },
      {
        question: 'Can I undo it later?',
        answer:
          'Yes, for as long as you have the document open here or among your recent documents. A file you downloaded opens as you cropped it, so keep the original as well.',
      },
      {
        question: 'Can I put two pages on one sheet?',
        answer: 'Yes. The download dialog can put several pages on each sheet, or arrange them as a booklet to fold.',
      },
      IS_IT_UPLOADED,
      IS_IT_FREE,
    ],
  },
};

export const TASK_LANDINGS: readonly Landing[] = TASKS.map(task => ({ ...PAGES[task], task, path: TASK_PATHS[task] }));

export const LANDINGS: readonly Landing[] = [HOME, ...TASK_LANDINGS];

/** What most people come for. There is room for these beside the name of the site; the others are in the list on every page. */
const IN_THE_HEADER: readonly Task[] = ['edit-text', 'fill-form', 'sign', 'redact', 'merge'];
export const HEADER_LANDINGS = TASK_LANDINGS.filter(({ task }) => task && IN_THE_HEADER.includes(task));
