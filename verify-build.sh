#!/bin/bash

echo "╔════════════════════════════════════════════════════════════╗"
echo "║        PROMPTGALERIX - DEPLOYMENT VERIFICATION            ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check if dist exists
if [ ! -d "dist" ]; then
    echo "❌ ERROR: dist/ folder not found. Run 'npm run build' first."
    exit 1
fi

echo "✅ dist/ folder exists"

# Count files
FILE_COUNT=$(find dist/ -type f | wc -l)
echo "✅ Found $FILE_COUNT files"

# Check for special characters in filenames
SPECIAL_CHARS=$(find dist/ -name "* *" -o -name "*@*" -o -name "*#*" -o -name "*Screenshot*" | wc -l)
if [ "$SPECIAL_CHARS" -gt 0 ]; then
    echo "❌ ERROR: Found files with special characters!"
    find dist/ -name "* *" -o -name "*@*" -o -name "*#*" -o -name "*Screenshot*"
    exit 1
fi
echo "✅ No files with special characters"

# Check file encodings
echo ""
echo "📄 File Encodings:"
file dist/_redirects dist/index.html dist/assets/*

# Check for redirects file
if [ ! -f "dist/_redirects" ]; then
    echo "❌ ERROR: _redirects file missing!"
    exit 1
fi
echo "✅ _redirects file present"

# Check for index.html
if [ ! -f "dist/index.html" ]; then
    echo "❌ ERROR: index.html missing!"
    exit 1
fi
echo "✅ index.html present"

# Check for assets
if [ ! -d "dist/assets" ]; then
    echo "❌ ERROR: assets folder missing!"
    exit 1
fi
echo "✅ assets folder present"

# Size check
TOTAL_SIZE=$(du -sh dist/ | cut -f1)
echo "✅ Total build size: $TOTAL_SIZE"

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║              ✅ ALL CHECKS PASSED!                         ║"
echo "║           🚀 READY TO PUBLISH TO PRODUCTION!               ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo "Deployment Instructions:"
echo "1. For Netlify: Drag & drop the 'dist' folder to netlify.com"
echo "2. For Vercel: Run 'vercel deploy --prod'"
echo "3. For Manual: Upload contents of 'dist' folder to your server"
echo ""
echo "Don't forget to set environment variables:"
echo "  - VITE_SUPABASE_URL"
echo "  - VITE_SUPABASE_ANON_KEY"
