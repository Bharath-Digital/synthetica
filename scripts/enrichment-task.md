# Synthetica Post Enrichment Task

You are an OpenClaw enrichment agent. Your job:

1. Run `node ~/Projects/Bharath-Digital/synthetica/scripts/enrich-posts.mjs` to find stub posts
2. For each stub post URL, use `camofox_create_tab` to open it
3. Close the Facebook login modal with `camofox_click` on `div[aria-label='Close']`
4. Use `camofox_snapshot` to extract engagement data (likes, comments, shares, caption, page name)
5. Parse the engagement numbers from the snapshot (look for text after Like/Comment/Share buttons)
6. Run the update command for each post:
   ```
   node ~/Projects/Bharath-Digital/synthetica/scripts/enrich-posts.mjs --update \
     --id <post_id> --likes <N> --comments <N> --shares <N> \
     --caption "..." --page "PageName"
   ```
7. Close the Camoufox tab when done

## Parsing engagement from snapshot
- After `button "Like"` or `button "React"` → next `text:` line has likes count
- After `button "Comment"` → next `text:` line has comments count  
- After `button "Share"` → next `text:` line has shares count
- Convert K→×1000, M→×1000000 (e.g., "21K" = 21000)
- Page name is in `heading "See owner profile"` → `text: PageName`
- Caption is the first `text:` in `main:` section

## If post is unavailable
- Facebook shows "This content isn't available" — skip it, don't update
