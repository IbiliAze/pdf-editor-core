/**
 * What has changed, for the people who use the editor: what they will notice, in their words. The developers' own list is
 * `CHANGELOG.rst`. Somebody whose own files may be affected by a fault is told so here, first, and what to do about it.
 */
export interface Release {
  readonly version: string;
  /** The month, as a machine reads it (`2026-12`). */
  readonly month: string;
  readonly summary: string;
  readonly parts: readonly { readonly title: string; readonly changes: readonly string[] }[];
}

export const RELEASES: readonly Release[] = [
  {
    version: '1.0.3',
    month: '2026-12',
    summary: 'A cleaner look for the panels, the menus and the cards. What the editor does has not changed.',
    parts: [
      {
        title: 'Changed',
        changes: [
          'Panels, menus and cards have one thin, even edge with a soft light at two corners, in place of a bright line along the top.',
          'If your device asks for more contrast or less transparency, that edge is now a clear, solid line.',
        ],
      },
    ],
  },
  {
    version: '1.0.2',
    month: '2026-12',
    summary: 'A small correction to how the site hands out its files. Nothing in the editor has changed.',
    parts: [
      {
        title: 'Fixed',
        changes: ['After an update, your browser asks for the new pictures and fonts at once. It could go on showing old ones for up to four hours.'],
      },
    ],
  },
  {
    version: '1.0.0',
    month: '2026-12',
    summary:
      'Eight Mile PDF has been rebuilt. It does what it did, at the same address, looks new, and can do a good deal more. Your account, your password and your list of downloads are still there.',
    parts: [
      {
        title: 'New things to do with a PDF',
        changes: [
          'Recognise text: the words in a scan or a photo are read in your browser, so that you can search, copy and redact them. In English, Dutch, French, German, Italian, Polish, Portuguese and Spanish.',
          'Compare with another PDF: two versions side by side or over each other, with a list of what changed.',
          'Comments: read and answer the comments that a PDF brings along, resolve them, and add your own to a note, a highlight, an underline or a strike-out.',
          'Form field: put text fields, tick boxes, radio buttons, dropdowns, dates and signature boxes on a page, and others can fill them in.',
          'Redact by kind: Find looks for email addresses, phone numbers, card numbers, IBANs and National Insurance numbers, and shows you each before it is marked.',
          'Download as another kind of file: pictures of the pages, plain text, Markdown, or the tables for a spreadsheet.',
          'Make the file smaller when you download it. Its pictures are made lighter, and its words stay sharp.',
          'Crop pages, put several on a sheet, or arrange them as a booklet. Cropping hides what is outside the frame and does not remove it.',
          'Bookmarks can be added, renamed and moved, and come along when you put PDFs together.',
          'Bates numbers, stamps such as Approved and Draft, and a tool that measures distances and areas.',
          'See what a file says about itself, such as its author and the program it was made with, change it, or leave it all out.',
        ],
      },
      {
        title: 'New in the editor',
        changes: [
          'The documents you work on are kept in your browser, so that closing the tab does not lose your work. They are under Recent documents, where you can remove them or turn this off. A reply to a comment that you have not finished is there as well when you come back. None of it is sent to us.',
          'Press Ctrl and K, or Command and K, and type what you want to do.',
          'A new look. The tools are in a sidebar that folds to its icons, and pages, style, find and the settings of the document share one panel beside your PDF.',
          'On a phone, the tools and panels are tabs at the foot of the screen, and the page has the rest of it.',
          'A dark theme. Choose light, dark, or the same as your device. Your pages stay white, so you see the document as it is.',
          'You choose how see-through the panels are, or make them solid.',
          'Drop a PDF on any of our pages and it opens in the editor, with the right tool in your hand.',
          'You are asked before you close a tab with changes that you have not downloaded and that are not kept in your browser.',
          'Every control has a name for a screen reader, and can be reached with the keyboard.',
          'A link to report a problem or an idea, in the editor and at the foot of these pages.',
        ],
      },
      {
        title: 'Changed',
        changes: [
          'Signing up is finished by the link in the email, which signs you in as well.',
          'When something in a document is redacted, the comments that came with it are left out of the download, unless you choose to keep them.',
          'A text size can have a half in it, such as 10.5.',
        ],
      },
      {
        title: 'Fixed',
        changes: [
          'Redact all, in Find, removes every letter of what it found. Before, the first or the last letter of a word could still be read in documents with unusually narrow or wide type. If you used Redact all in an older version, look at those files again. What you marked by hand was removed.',
          'A form that you flatten looks as it did before. Its ticks could be missing, and in some forms the fields stayed open to changes. If you flattened a form so that nobody could change it, open that file and check.',
          'The radio button that you choose is the one in the download. In some forms, above all when pages had been moved, the file could have another one chosen. If you filled in a form with radio buttons in an older version, open that file and check.',
          'A page that you duplicate shows the same answers as the one it was made from, in the download as on the screen.',
          'A link inside a PDF leads to the right page after you put PDFs together, add pages or download some of them.',
          'What a PDF hides on a layer when it is opened stays hidden in what you download. Before, it came to light when PDFs were put together, some of the pages were downloaded, or something was redacted. It is still in the file, except on a page that you redact.',
          'An answer in a form is set in the size that the form asks for.',
          'Letters such as Ł in a form or a watermark no longer stop the download.',
          'Answers in a form stay visible in the download after you add another PDF or a blank page, and a long answer is no longer set in very large type.',
          'A long text box wraps in the download as it does on the screen.',
          'Pictures and signatures stand upright on a page that has been turned.',
          'A line you changed is always in the download, also when its page has been turned.',
          'What you add to a cropped page lands where you put it.',
          'Typing 24 as a text size gives 24.',
          'The last line of a paragraph stays in sight while you type in it.',
          'The first Undo after writing a note works.',
          'You are told when a PDF you insert is damaged, and asked for the password when it has one.',
          'Find looks into the answers of a form as well, and so does Redact all.',
          'When a font does not have a letter you typed, one that looks like it and has the letter is used. If something could still not be written, you are told so with the download.',
          'A PDF that was protected with a password keeps its title and its author.',
          'An answer that a form brought along is no longer shown twice, one over the other.',
        ],
      },
    ],
  },
];
