#!/bin/bash
# Process satellite images: crop to square, resize to 2048x2048, convert to WebP
# Requires: sips (macOS), cwebp (brew install webp)

set -e

IMAGES_DIR="$(dirname "$0")/../public/images"
SIZE=2048
WEBP_QUALITY=85

echo "=== Terra Viva - Image Processing ==="
echo "Target: ${SIZE}x${SIZE} WebP (quality ${WEBP_QUALITY})"
echo ""

for category in ice forests oceans cities atmosphere; do
    dir="$IMAGES_DIR/$category"
    if [ ! -d "$dir" ]; then
        echo "SKIP: $dir not found"
        continue
    fi

    echo "--- $category ---"
    index=1

    for src in "$dir"/*.jpg "$dir"/*.jpeg "$dir"/*.png "$dir"/*.tif "$dir"/*.tiff; do
        [ -f "$src" ] || continue

        base=$(basename "$src")
        output="$dir/${category}-$(printf '%02d' $index).webp"
        tmp="$dir/_tmp_resize.png"

        # Get dimensions
        w=$(sips -g pixelWidth "$src" | tail -1 | awk '{print $2}')
        h=$(sips -g pixelHeight "$src" | tail -1 | awk '{print $2}')

        echo "  $base (${w}x${h})"

        # Crop to square (center crop using the smaller dimension)
        if [ "$w" -gt "$h" ]; then
            crop_offset=$(( (w - h) / 2 ))
            sips --cropToHeightWidth "$h" "$h" "$src" --out "$tmp" > /dev/null 2>&1
        elif [ "$h" -gt "$w" ]; then
            sips --cropToHeightWidth "$w" "$w" "$src" --out "$tmp" > /dev/null 2>&1
        else
            cp "$src" "$tmp"
        fi

        # Resize to target
        sips --resampleHeightWidth "$SIZE" "$SIZE" "$tmp" --out "$tmp" > /dev/null 2>&1

        # Convert to WebP
        cwebp -q "$WEBP_QUALITY" -m 6 "$tmp" -o "$output" > /dev/null 2>&1

        # Report size
        outsize=$(ls -lh "$output" | awk '{print $5}')
        echo "    -> $(basename "$output") ($outsize)"

        rm -f "$tmp"
        index=$((index + 1))
    done
    echo ""
done

# Clean up original files (keep only .webp)
echo "=== Cleanup: removing original files ==="
for category in ice forests oceans cities atmosphere; do
    dir="$IMAGES_DIR/$category"
    for f in "$dir"/*.jpg "$dir"/*.jpeg "$dir"/*.png "$dir"/*.tif "$dir"/*.tiff; do
        [ -f "$f" ] || continue
        echo "  rm $(basename "$f")"
        rm "$f"
    done
done

echo ""
echo "=== Done ==="
# Show final sizes
echo ""
for category in ice forests oceans cities atmosphere; do
    dir="$IMAGES_DIR/$category"
    count=$(ls "$dir"/*.webp 2>/dev/null | wc -l | tr -d ' ')
    size=$(du -sh "$dir" 2>/dev/null | awk '{print $1}')
    echo "$category: $count images, $size total"
done
