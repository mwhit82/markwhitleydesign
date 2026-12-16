#!/bin/bash
set -eu
node art/rally-v2/routes.mjs
for i in 0 1 2 3; do
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python art/rally-v2/seasons.py -- "$i" 3840 > "/private/tmp/rally-4k-$i.log" 2>&1
done
