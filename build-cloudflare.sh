#!/bin/sh
set -e
sh build.sh
rm -rf public
mkdir public
cp admin.js index.html 404.html robots.txt _headers public/
echo "Cloudflare output ready in public/"
