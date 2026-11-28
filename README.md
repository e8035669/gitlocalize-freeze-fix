# GitLocalize discussion freeze fix

Stops the GitLocalize editor from freezing when one discussion contains thousands of `segment_ids`,
and shows the Delete menu on every discussion so you can try deleting one that isn't yours.

## Freeze fix

The editor runs one jQuery query and `addClass` per segment id of every discussion
(`markSegments` in `editor-*.js`). This script caps each discussion's `segment_ids` to the first 10
as the API response arrives, so the loop stays small. The thread is still shown and can still be
replied to. Only the extra highlights on the other segments are dropped.

It works on any editor version because it patches the API response, not the bundle.

## Delete menu for every discussion

The editor only shows a thread's Delete option to the author of its first comment
(`canDelete` in `editor-*.js` compares user ids). This script rewrites every comment's `user_id` to
yours as the discussions API response arrives, so the Delete menu shows on any thread, including
ones started by someone else.

This does **not** change who the server actually lets you delete. It only makes the button appear;
the request still goes to the real `DELETE .../discussions/:id` endpoint, and the server decides.
After every delete attempt the script re-fetches the discussion list and logs to the console whether
the thread is actually gone or the server kept it, for example:

```
[gitlocalize-fix] DELETE 8616 -> HTTP 200; the discussion is gone from the server
[gitlocalize-fix] DELETE 8616 -> HTTP 200; the server STILL has this discussion (not deleted)
```

Open the browser console (F12) to see these after clicking Delete. Set `SHOW_DELETE_FOR_ALL = false`
at the top of the script to turn this part off and keep only the freeze fix.

## Install

**Tampermonkey**: open `gitlocalize-discussion-freeze-fix.user.js` in Tampermonkey (or paste it into a new script).

**Chrome extension**: `chrome://extensions` -> enable Developer mode -> Load unpacked -> choose the `extension/` folder.
Requires Chrome 111+ (`"world": "MAIN"`).

Use one of the two, not both.

## Notes

- Change `MAX_IDS` at the top of the script to raise or lower the cap. In testing, 10 ids loaded as fast as 1, and 25 ids already took about 4x longer.
- It does not change who can delete a discussion. Forcing the editor's `canDelete` to `true` only shows the Delete menu; in testing the thread reappeared after a reload, so it is deliberately not included.
