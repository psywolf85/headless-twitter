# Examples

## First time setup

```bash
npm install -g headless-twitter
npx playwright install chromium
headless-twitter twitter timeline '' 0 --setup
# Log in to Twitter in the browser window that opens
# Close when done — session saved, no re-auth needed
```

## Read timeline

```bash
headless-twitter twitter timeline '' 20
```

## Search tweets

```bash
headless-twitter twitter search "golang concurrency" 15
```

## Get user's tweets

```bash
headless-twitter twitter user "@gvanrossum" 10
```

## JSON output (for piping)

```bash
headless-twitter twitter timeline '' 10 --json | jq '.tweets[0]'
```

## Save to file

```bash
headless-twitter twitter timeline '' 50 --json > tweets.json
```

## Use custom session

```bash
HT_SESSION_DIR=~/.twitter-work headless-twitter twitter timeline '' 10
```
