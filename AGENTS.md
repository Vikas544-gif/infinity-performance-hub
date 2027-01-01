# Infinity Performance Hub — agent rules

1. Push se pehle: `bash scripts/check.sh` chalao aur output paste karo. Fail = push nahi.
2. master par push = turant live deploy (Cloudflare Git integration). Koi preview gate nahi hai.
3. Adhoora kaam branch par rakho; master par sirf verified commit (syntax + helpers + local test).
4. Merge/push ke ~2 min baad live URL par apna change khud confirm karo.
5. Numbers sirf sheets/pages ke apne source se — koi naya number invent nahi, na guess.
6. Secrets repo me kabhi nahi (Gemini key Cloudflare env `GEMINI_KEY` me hai).
