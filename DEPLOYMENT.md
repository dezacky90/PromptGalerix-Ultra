# Deployment Guide - PromptGalerix

## Pre-Deployment Checklist

✅ **Build Status**: Production build successful (900KB optimized)
✅ **Environment Variables**: Configured in `.env`
✅ **Database**: Supabase connected and migrations applied
✅ **Routing**: SPA redirects configured via `_redirects`
✅ **Premium Features**: Set to "Coming Soon" status
✅ **File Names**: All deployment-safe (no special characters)
✅ **Encoding**: UTF-8/ASCII only
✅ **Security**: CSP headers configured

---

## Deployment Options

### Option 1: Netlify (Recommended)

1. **Connect Repository**
   - Go to [Netlify](https://netlify.com)
   - Click "Add new site" → "Import an existing project"
   - Connect your Git repository

2. **Build Settings**
   ```
   Build command: npm run build
   Publish directory: dist
   ```

3. **Environment Variables**
   Add these in Netlify Dashboard → Site settings → Environment variables:
   ```
   VITE_SUPABASE_URL=https://vjromogokhlzmdbfysvd.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZqcm9tb2dva2hsem1kYmZ5c3ZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjEzNDk2MTcsImV4cCI6MjA3NjkyNTYxN30.FekOunFm3EXgVZd8uv98Yk5FLvto71mx8BrzkKr3NI8
   ```

4. **Deploy**
   - Click "Deploy site"
   - Netlify will automatically build and deploy

---

### Option 2: Vercel

1. **Connect Repository**
   - Go to [Vercel](https://vercel.com)
   - Click "New Project"
   - Import your Git repository

2. **Framework Preset**: Vite

3. **Environment Variables**
   Add the same variables as Netlify

4. **Deploy**
   - Click "Deploy"
   - Vercel will build and deploy automatically

---

### Option 3: Manual Deploy (Any Static Host)

1. **Build the project**
   ```bash
   npm run build
   ```

2. **Upload `dist` folder** to your hosting provider:
   - AWS S3 + CloudFront
   - GitHub Pages
   - Firebase Hosting
   - Any static file server

3. **Important**: Ensure your server redirects all routes to `index.html` for SPA routing

---

## Post-Deployment Verification

### 1. Test Core Features
- [ ] Homepage loads correctly
- [ ] User registration works
- [ ] User login works
- [ ] Prompt browsing works
- [ ] Search functionality works
- [ ] Admin panel accessible

### 2. Test Premium Features Display
- [ ] "Coming Soon" badges show for:
  - Affiliate Program
  - My Gallerix
  - Contributor Hub

### 3. Test Membership System
- [ ] Membership page displays correctly
- [ ] Stripe checkout redirects work (if configured)
- [ ] User tier displays correctly in profile

### 4. Test Admin Features
- [ ] Admin login works
- [ ] Content management works
- [ ] User management works
- [ ] Analytics dashboard loads

---

## Enabling Premium Features (Future)

When ready to activate premium features:

1. Open `src/utils/premiumFeatures.ts`
2. Change `comingSoon: true` to `comingSoon: false` for desired features
3. Rebuild and redeploy:
   ```bash
   npm run build
   ```

---

## Troubleshooting

### Routes return 404
- Ensure `_redirects` file is in `dist` folder
- Check hosting provider's SPA routing configuration

### Supabase Connection Failed
- Verify environment variables are set correctly
- Check Supabase project is active
- Verify API keys are valid

### Build Fails
- Clear node_modules: `rm -rf node_modules && npm install`
- Clear build cache: `rm -rf dist`
- Try building again: `npm run build`

---

## Support

For issues or questions:
1. Check console errors in browser DevTools
2. Review Supabase logs in dashboard
3. Check hosting provider's deployment logs

---

**Ready to Deploy! 🚀**
