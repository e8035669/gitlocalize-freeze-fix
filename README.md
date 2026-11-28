# GitLocalize discussion freeze fix

Stops the GitLocalize editor from freezing when one discussion contains thousands of `segment_ids`.

The editor runs one jQuery query and `addClass` per segment id of every discussion
(`markSegments` in `editor-*.js`). This script caps each discussion's `segment_ids` to the first 10
as the API response arrives, so the loop stays small. The thread is still shown and can still be
replied to. Only the extra highlights on the other segments are dropped.

It works on any editor version because it patches the API response, not the bundle.

## Install

**Tampermonkey**: open `gitlocalize-discussion-freeze-fix.user.js` in Tampermonkey (or paste it into a new script).

**Chrome extension**: `chrome://extensions` -> enable Developer mode -> Load unpacked -> choose the `extension/` folder.
Requires Chrome 111+ (`"world": "MAIN"`).

Use one of the two, not both.

## Notes

- Change `MAX_IDS` at the top of the script to raise or lower the cap. In testing, 10 ids loaded as fast as 1, and 25 ids already took about 4x longer.
- It does not change who can delete a discussion. Forcing the editor's `canDelete` to `true` only shows the Delete menu; in testing the thread reappeared after a reload, so it is deliberately not included.
