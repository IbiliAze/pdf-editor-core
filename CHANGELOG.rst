Changelog
=========

Hub: `docs/README.md <docs/README.md>`_

What changed in Eight Mile PDF, newest first.

1.0.3 (2026-12-31)
------------------

The panes have a quieter edge, in the editor and on the public pages. What the editor does has not changed.

- A pane is held by one thin, even rim, which brightens a little at two corners. The bright line along its top is gone. A
  browser that cannot paint a border alone shows the even rim.
- The sidebar, the panel beside the document and the cards are clearer, and in the dark they cast no shadow. Text on them
  is still held at 4.5:1 (``glass.test.tsx``).
- For somebody who asks for more contrast or less transparency, and in forced colours, the rim is a solid line.
- The runbooks say what the registry keeps, and where that is set (``docs/runbooks/release.md``).

1.0.2 (2026-12-23)
------------------

What the first run against the live site showed. Nothing in the editor has changed. 1.0.1 was tagged with the same and
never deployed: the attacks on the sealed copy found that the answer for a missing script was called a script itself.

- An address under ``/assets/`` or ``/fonts/`` that leads to no file is answered by this site's own proxy conf, with the
  same status, and no longer by an error page of 0.x's server. It is called text, whatever the address ends in, and the
  page that says that nothing answers is called a page.
- Browsers ask for a newer copy of a picture, a font or a script that has no hash in its name, as nginx says. The
  Cloudflare in front had told them to keep each for four hours. That is a rule there, for this host's files alone: pages
  and the API are not kept by it (``docs/runbooks/release.md``).
- The jobs ``accounts:move`` and ``accounts:back`` are gone from the pipeline, with their script. The accounts have been
  moved. The way back to 0.x stays until 1.1.0, in the pipeline of ``v1.0.0``, and no release is deployed while the proxy
  leads to 0.x (``docs/runbooks/first-deploy.md``).
- The tests of very long lines measure how the work grows with the text, and not its milliseconds.
- The longest tests of *Compare* are many small ones with the same comparisons, so that a busy machine ends each in time.

1.0.0 (2026-12-23)
------------------

Eight Mile PDF has been rebuilt. It does what it did, on the same address, looks new, and can do a good deal more. Your
account, your password and your list of downloads are still there, and whoever was signed in stays signed in.

New things to do with a PDF
~~~~~~~~~~~~~~~~~~~~~~~~~~~

All of them happen in the browser. No page, word or picture of a document is sent anywhere.

- **Recognise text** in a scan or a photo, in eight languages, so that it can be searched, copied and redacted. The engine
  and its languages come from the site itself. What was missed or misread is not found by Find or Redact, and the editor
  says how sure it was of each page.
- **Compare with another PDF**: side by side or overlaid, with a list of the words, pages and places that differ.
- **Comments**: those that a PDF brings along, with their replies, and your own on a note, a highlight, an underline or a
  strike-out. They are written as other PDF programs read them, or left out.
- **Form field**: text, tick boxes, radio buttons, dropdowns, dates and signature boxes that others can fill in. A field
  that came with the file can be taken out. A signature box is an empty one, and signs nothing.
- **Redact by kind**: email addresses, phone numbers, card numbers, IBANs and National Insurance numbers, each shown before
  it is marked. Pictures are not searched.
- **Other kinds of file**: PNG and JPEG pictures, plain text, Markdown, and tables as CSV. What is under a redaction is in
  none of them. Headings and tables are found by how the page looks.
- **Make the file smaller**, in three steps. Only pictures lose detail.
- **Crop** pages, several **pages on a sheet**, and **booklets**. Cropping hides and does not remove, and the page says so.
- **Bookmarks** can be added, renamed and moved, and come along when PDFs are put together.
- **Bates numbers**, **stamps** and **measuring** of distances and areas. A stamp is ink, and no digital signature.
- **Details**: what a file says about itself, on the page and out of sight, to be changed or left out.

New in the editor
~~~~~~~~~~~~~~~~~

- **Your documents are kept in your browser** while you work on them, so that closing the tab loses nothing. They are under
  Recent documents, where they can be removed and this can be turned off. Password-protected files, and those of more than
  100 MB, are not kept. A comment or a reply that you have not finished is kept with its document, and is not posted.
- **Commands**, with ``Ctrl+K`` or ``Cmd+K``: type what you want to do.

- **A new look.** The tools are in a sidebar that folds to its icons. Pages, style, find and the settings of the whole
  document share one panel beside your PDF. On a phone they are tabs at the foot of the screen.
- **Light, dark, or as your device is**, and how see-through the panels are. Your choice stays in your browser. Pages stay
  white in the dark, so that you see your document as it is.
- **The editor has an address of its own**, ``/app``. Every page of the site takes a dropped PDF and opens it there. Old
  links and bookmarks lead to the right place.
- **A link to report a problem or an idea**, in the sidebar and in Help. It opens GitHub.
- **You are asked before you close a tab** that has changes you have not downloaded and that are not kept in the browser.
- **A name for every control**, for whoever uses a screen reader, and a way to every one with the keyboard.

Changed
~~~~~~~

- **Signing up is finished by the link in the email.** Everybody who signs up now sees "Check your email", and the link
  signs you in.
- When something in a document is redacted, the comments that came with it are left out of the download on every page,
  because they may say what was redacted. The download dialog can keep those of the pages without a redaction.
- Emails are written to your address in lower case.
- A size of type can have a half in it, such as 10.5.

Fixed
~~~~~

- **Redact all could leave the first or the last letter of a word to be read**, in documents with unusually narrow or wide
  type. It could also mark the wrong place after a turn was undone. If you used it before 1.0.0, look at those files again.
  What you marked by hand was removed as it should be.
- Flattening a form could lose its ticks, draw boxes over it that were not there, bring a hidden field to light, or give
  back the form unflattened without a word. It now shows every field as it looked, and the download stops if it cannot be
  done.
- The radio button that was chosen could be another one in the download: when pages had been moved, and in forms where two
  buttons have one label or one of them is hidden. If you filled in such a form before 1.0.0, open that file and check.
- A duplicated page kept the answers that the form had before, though the screen showed the new ones.
- A page with links brought an unseen copy of every page they lead to into a new file: when PDFs were put together, a page
  was added, or some of the pages were downloaded. The links led there, the file was larger than it had to be, and it held
  pages that nobody was shown.
- A layer that is switched off came to light in every file that was written anew: when PDFs were put together, a page was
  added, some of the pages were downloaded, or something was redacted. What a document hides when it is opened stays hidden
  in the download now. It is still in the file, except on a page with a redaction.
- An answer in a form is set in the size that the form asks for.
- Letters such as "Ł" in a form or a watermark stopped the download.
- Answers typed into a form could be hidden in the download when another PDF or a blank page had been added, and a long
  answer was set in very large type.
- A long text box ran off the page in the download, though it wrapped on the screen.
- A picture or a signature came out on its side on a page that was turned.
- A changed line could be missing from the download when its page had been turned.
- What was added to a page that is cropped landed beside where it was put.
- Typing 24 as a size gave 44.
- The last line of a paragraph was hidden while you typed in it.
- The first Undo after writing a note did nothing.
- Putting in a protected or damaged PDF failed without a word.
- Find and Redact all did not look into the answers of a form.
- Words were left out of the download without a word when their font did not arrive or did not have a letter. A font that
  looks like it and has the letter is used now, and what could still not be written is said with the download.
- A PDF that had a password lost its title and its author.
- An answer that a form brought along was shown twice, one over the other.
- A browser that hands out noise in place of what was drawn could have put that noise into a redacted page. The download
  stops there now, and says why.

For whoever runs it
~~~~~~~~~~~~~~~~~~~

- One image, ``pdf-editor-core``, with the site, the editor and the API, and Postgres in place of MySQL. Accounts are
  copied once, by a command (`ADR-0010
  <docs/adrs/0010-accounts-are-copied-from-mysql-once-with-their-sessions.md>`_).
- A release is a tag. A push to ``main`` no longer deploys.
- While the accounts are moved, an editor that was open from before asks its reader to sign in, and cannot download until
  the move is done.

0.2.2 and before
----------------

See the tags. 0.2.0 made redaction remove what lies under it from the whole file, and brought the legal pages.
