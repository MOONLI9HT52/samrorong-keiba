#!/bin/sh
# 배포 직전에 코드 파일 주소에 내용 해시를 붙인다. 브라우저에 남은 예전 코드가 쓰이지 않는다. 사용: sh stamp.sh <폴더>
set -e
cd "$1"
v=$(cat index.html *.js style.css | sha256sum | cut -c1-10)
sed -i -E "s/(src|href)=\"([a-z]+\.(js|css))\"/\1=\"\2?v=$v\"/g" index.html
printf %s "$v" > version.txt
