# Quick Login Guide

## Run This on Your Desktop/Laptop

```bash
cd /mnt/linux_disk/opensource/headless-twitter
npm run setup
```

### What Happens
1. **Browser opens** (Chrome/Chromium) automatically
2. **Twitter login page** shows
3. **You log in** with your Twitter credentials
4. **Session saved** automatically
5. **Close browser** when done

⏱️ **Allow 2-3 minutes** - Twitter login is slow

---

## Then Tell Me

Once browser closes, run this to test:

```bash
node index.js twitter timeline '' 5
```

If tweets appear → ✅ login worked!  
If no tweets → run with debug:

```bash
node index.js twitter timeline '' 5 --debug
```

Share debug output if issues.

---

## Troubleshooting

### Browser Doesn't Open
- Make sure X11 forwarding enabled (if SSH)
- Check: `echo $DISPLAY` should return something

### Login Takes Forever
- Normal for Twitter (handles anti-bot measures)
- Wait up to 5 minutes
- Don't refresh page

### Session Not Saving
- Check permissions: `ls -la ~/.headless-twitter/sessions/`
- Space available: `df -h ~/`

---

## When Ready

1. Run `npm run setup`
2. Login in browser
3. Close browser
4. Come back here and tell me login done
5. We'll run tests

Ready? Go!
