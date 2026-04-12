# Full Test Checklist

Run these after `npm run setup` login complete.

## 1. Basic Functionality

```bash
# Timeline (should show 5 tweets with details)
node index.js twitter timeline '' 5

# Search (nodejs keyword)
node index.js twitter search "nodejs" 5

# User tweets (@nodejs account)
node index.js twitter user "@nodejs" 5

# Following feed
node index.js twitter following '' 5
```

**Expected**: Each command shows formatted tweets with author, text, likes, retweets, timestamp.

---

## 2. JSON Output

```bash
# Get JSON, validate structure
node index.js twitter timeline '' 3 --json | jq .

# Check these fields exist in output:
# - source: "twitter"
# - mode: "timeline"
# - count: 3
# - tweets: array
# - tweets[0].author, .text, .likes, .url
```

**Expected**: Valid JSON, all tweet fields present.

---

## 3. Empty Results / Edge Cases

```bash
# Search with unlikely term
node index.js twitter search "xyzabc123notarealterm" 10

# Non-existent user
node index.js twitter user "@nonexistentuser12345" 5
```

**Expected**: Shows "(no tweets found)" with helpful tips.

---

## 4. Output Quality

After running timeline, check:
- ✓ Text wraps at ~110 chars
- ✓ Numbers formatted (1,000 not 1000)
- ✓ Emoji render: ❤️ 🔄 💬 📅
- ✓ URLs are clickable
- ✓ Header shows mode context (📊 Twitter Feed, 🔍 Search, etc)

---

## 5. Limit Handling

```bash
# Test boundaries
node index.js twitter timeline '' 1      # min
node index.js twitter timeline '' 50     # mid
node index.js twitter timeline '' 100    # max

# Should fail (over limit)
node index.js twitter timeline '' 101
```

**Expected**: First 3 work, last fails with clear error.

---

## 6. Debug Mode

```bash
# Shows XHR responses + extraction details
node index.js twitter timeline '' 5 --debug

# Look for:
# [DEBUG] XHR response from https://x.com/...
# [DEBUG] Keys: ...
# [DEBUG] Extract: found X TweetWithVisibilityResults, Y Tweet nodes, Z complete tweets
```

**Expected**: Shows extraction counts. If Z=0 while Y>0, GraphQL structure changed.

---

## 7. Performance

```bash
# Fetch 100 tweets, time it
time node index.js twitter timeline '' 100

# Check system:
# - No zombie Chrome processes after
# - Memory returns to baseline
ps aux | grep chrome | grep -v grep | wc -l  # Should be 0 after done
```

**Expected**: Completes in <30s, cleans up processes.

---

## 8. Session Persistence

```bash
# Run same command twice
node index.js twitter timeline '' 3
node index.js twitter timeline '' 3

# Check timestamps - should be different tweets (or same if timeline hasn't updated)
# Both should work without re-login
```

**Expected**: Both succeed without setup prompt.

---

## Report Format

After testing, report:
```
✅/❌ Test Name
   Result: [brief description]
   Issue: [if failed]
```

Example:
```
✅ Timeline fetch
   Result: Got 5 tweets with all fields
   
❌ User search
   Result: 0 tweets found (debug shows 0 Tweet nodes extracted)
   Issue: GraphQL structure might have changed, check --debug output
```

---

## If GraphQL Extraction Fails

1. Run with `--debug` flag
2. Check [DEBUG] output counts
3. If Tweet nodes > 0 but tweets = 0: extraction logic broken
4. Share debug output + we'll fix extraction

If extraction counts all 0: Twitter API response structure changed completely.
