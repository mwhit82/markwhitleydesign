#!/bin/bash
set -eu
project=/private/tmp/PocketRally2Render
unity=/Applications/Unity/Hub/Editor/6000.6.7f1/Unity.app/Contents/MacOS/Unity
if [ ! -d "$project/Assets" ]; then
  "$unity" -batchmode -quit -createProject "$project" -logFile /private/tmp/rally-unity-init.log
fi
mkdir -p "$project/Assets/Editor"
cp art/rally-v2/unity/RallyFinish.cs "$project/Assets/Editor/"
cp art/rally-v2/unity/Season.shader "$project/Assets/"
export RALLY_OUT="$PWD/art/rally-v2"
"$unity" -batchmode -projectPath "$project" -executeMethod RallyFinish.Render -quit -logFile /private/tmp/rally-unity.log
node art/rally-v2/preview.mjs
