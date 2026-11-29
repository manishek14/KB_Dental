#!/bin/bash
# Generate premium image assets for Banafsheh Dental Clinic homepage
set -u
DIR="/home/z/my-project/public/images"
mkdir -p "$DIR"

gen() {
  local prompt="$1" out="$2" size="$3"
  for attempt in 1 2 3; do
    if z-ai image -p "$prompt" -o "$DIR/$out" -s "$size"; then
      echo "OK: $out"
      return 0
    fi
    echo "Retry $attempt failed for $out"
    sleep 3
  done
  echo "FAILED: $out"
}

# --- Hero slides (wide, dark luxury green + gold) ---
gen "Luxurious modern dental clinic interior at night, deep emerald green walls with dark wood panels, elegant gold accents, state of the art dental chair, warm ambient lighting, cinematic photography, premium medical aesthetic, photorealistic, high quality, detailed" "hero-1.png" "1536x768"

gen "Close up portrait of a beautiful young woman with radiant perfect white smile, joyful expression, dark emerald green background, soft golden rim lighting, luxury dental clinic advertising photography, cinematic, photorealistic, high quality" "hero-2.png" "1536x768"

gen "Modern high tech dental treatment room, dentist in dark scrubs treating patient, sleek dental microscope and digital equipment, deep green and gold interior design, moody cinematic lighting, premium healthcare photography, photorealistic, detailed" "hero-3.png" "1536x768"

# --- Doctors (portrait) ---
gen "Professional portrait of a distinguished middle aged Iranian male dentist with short beard and glasses, wearing white medical coat over dark shirt, confident warm smile, arms crossed, dark emerald green clinic background with soft gold bokeh, studio photography, photorealistic, high quality" "doctor-1.png" "864x1152"

gen "Professional portrait of a young Iranian female dentist wearing elegant dark green hijab and white medical coat, kind confident smile, holding dental mirror, dark green clinic background with soft gold bokeh lights, studio photography, photorealistic, high quality" "doctor-2.png" "864x1152"

gen "Professional portrait of a young handsome Iranian male dental specialist, clean modern hairstyle, white medical coat, friendly confident expression, dark emerald green background with warm golden bokeh, studio photography, photorealistic, high quality" "doctor-3.png" "864x1152"

gen "Professional portrait of an Iranian female orthodontist wearing stylish beige hijab and white medical coat, gentle professional smile, stethoscope-free clean look, dark green luxurious clinic background, gold bokeh, studio photography, photorealistic, high quality" "doctor-4.png" "864x1152"

# --- Before / After (macro smile) ---
gen "Extreme macro close up photograph of a smiling mouth with dull yellow stained teeth, dental before photo, clinical photography, neutral soft lighting, realistic skin texture, high quality, detailed" "case-before-1.png" "1024x1024"

gen "Extreme macro close up photograph of a smiling mouth with perfect bright white aligned teeth after professional whitening, dental after photo, clinical photography, neutral soft lighting, realistic skin texture, high quality, detailed" "case-after-1.png" "1024x1024"

gen "Extreme macro close up photograph of a smiling mouth with crowded crooked misaligned lower teeth, dental before photo, clinical photography, soft neutral lighting, realistic, high quality" "case-before-2.png" "1024x1024"

gen "Extreme macro close up photograph of a smiling mouth with perfectly straight white teeth after orthodontic treatment, dental after photo, clinical photography, soft neutral lighting, realistic, high quality" "case-after-2.png" "1024x1024"

# --- News (landscape) ---
gen "Elegant dental clinic reception open day event, modern luxury interior with green plants and gold details, patients being welcomed, warm lighting, event photography, photorealistic, high quality" "news-1.png" "1152x864"

gen "Latest generation digital dental scanner and 3D imaging equipment in a modern clinic, technology photography, dark green and gold interior, clean futuristic look, photorealistic, high quality, detailed" "news-2.png" "1152x864"

gen "Happy children visiting a modern dental clinic for a free check up day, friendly dentist showing them how to brush teeth, bright cheerful atmosphere with green and gold decor, event photography, photorealistic, high quality" "news-3.png" "1152x864"

echo "ALL DONE"
