# Credits

Terra Viva is a work by Francesco Mariano (composition and development). The code is released under the Apache License 2.0 (see [LICENSE](LICENSE)). The images and the data listed here keep the licences of their owners.

## Satellite images

The app loads twenty images from `public/images/`, in five sets (ice, forests, oceans, cities, atmosphere). This repository contains the four whose licence allows redistribution. The other sixteen are replaced by generated placeholders with the same file name and the same size (2048 x 2048 pixels), so the code runs unchanged. The [online version](https://terraviva.francescomariano.art/) shows all twenty.

### Images included

| File | Image | Credit | Licence | Changes |
|---|---|---|---|---|
| `forests/forests-01.webp` | [Amazon rainforest](https://www.esa.int/ESA_Multimedia/Images/2021/03/Amazon_rainforest), ESA | Contains modified Copernicus Sentinel data (2019), processed by ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Resized to 2048 x 2048 pixels, WebP |
| `forests/forests-02.webp` | [Bolivian forest comparing Sentinel-2 and Biomass](https://www.esa.int/ESA_Multimedia/Images/2025/06/Bolivian_forest_comparing_Sentinel-2_and_Biomass), ESA | ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Centre square crop, resized to 2048 x 2048 pixels, WebP |
| `forests/forests-03.webp` | [Earth from Space: The Amazon plume](https://www.esa.int/ESA_Multimedia/Images/2024/03/Earth_from_Space_The_Amazon_plume), ESA | Contains modified Copernicus Sentinel data (2022), processed by ESA | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Centre square crop, resized to 2048 x 2048 pixels, WebP |
| `oceans/oceans-04.webp` | [Belize reef from Sentinel-2C](https://www.esa.int/ESA_Multimedia/Images/2024/09/Belize_reef_from_Sentinel-2C), ESA | Contains modified Copernicus Sentinel data (2024), processed by ESA | [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | Top band with the EU, Copernicus and ESA logos cropped out, square crop, resized to 2048 x 2048 pixels, WebP |

Each adapted file carries the licence of its source, CC BY-SA 3.0 IGO for `forests-01`, `forests-02` and `oceans-04`, CC BY 4.0 for `forests-03`. Their use here implies no endorsement by ESA. The crops and conversions were made with `scripts/process-satellite-images.sh`, and for `oceans-04` from the full-size original published by ESA.

### Images replaced by placeholders

| File | Original image | Source | Why it is not included |
|---|---|---|---|
| `ice/ice-01.webp` | [Antarctic summer midnight captured by Sentinel-2](https://dataspace.copernicus.eu/gallery/2024-12-29-antarctic-summer-midnight-captured-sentinel-2) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `ice/ice-03.webp` | [The Brunt Ice Shelf in Antarctica](https://dataspace.copernicus.eu/gallery/2023-1-26-brunt-ice-shelf-antarctica) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `ice/ice-04.webp` | [Gunnbjørn Fjeld, the highest peak in Greenland](https://dataspace.copernicus.eu/gallery/2024-10-31-gunnbjorn-fjeld-highest-peak-greenland) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `forests/forests-05.webp` | [CDSE expands with first Copernicus LCFM products](https://dataspace.copernicus.eu/gallery/2020-12-31-cdse-expands-first-copernicus-lcfm-products) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-01.webp` | [Shark Bay's seagrass meadows](https://dataspace.copernicus.eu/gallery/2026-1-19-shark-bays-seagrass-meadows-vital-ecosystems-life-earth) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-02.webp` | [A clear view of Faial, Azores](https://dataspace.copernicus.eu/gallery/2025-3-3-clear-view-faial-azores-portugal) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `oceans/oceans-03.webp` | [Summer vibes on the Maldives](https://dataspace.copernicus.eu/gallery/2024-6-29-summer-vibes-maldives) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-01.webp` | [A high resolution view of Guimarães](https://dataspace.copernicus.eu/gallery/2023-6-26-high-resolution-view-guimaraes-european-green-capital-2026) | Copernicus Data Space Ecosystem gallery, Copernicus Contributing Missions | Portal terms, and very high resolution data credited to CNES with all rights reserved |
| `cities/cities-02.webp` | [EU Space Week in Seville](https://dataspace.copernicus.eu/gallery/2023-9-23-eu-space-week-seville) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-03.webp` | [Earth from Space: Star cities](https://www.esa.int/ESA_Multimedia/Images/2024/12/Earth_from_Space_Star_cities) | ESA, imagery by Airbus DS and GEOSAT | No open licence on the ESA page |
| `cities/cities-04.webp` | [The city where everyone wants to live](https://dataspace.copernicus.eu/gallery/2023-3-8-city-where-everyone-wants-live) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `cities/cities-05.webp` | [Europe at night from space](https://www.esa.int/ESA_Multimedia/Images/2025/12/Europe_at_night_from_space) | ESA/NASA/Cities at Night | ESA Standard Licence, additional permission required |
| `atmosphere/atmosphere-01.webp` | [Full Earth disc](https://www.esa.int/ESA_Multimedia/Images/2023/05/Full_Earth_disc) | EUMETSAT/ESA | ESA Standard Licence, additional permission required |
| `atmosphere/atmosphere-02.webp` | [Surface and cloud-top temperatures from MTG-Sounder](https://www.esa.int/ESA_Multimedia/Images/2026/01/Surface_and_cloud-top_temperatures_from_MTG-Sounder) | Visual produced by EUMETSAT | No open licence on the ESA page |
| `atmosphere/atmosphere-03.webp` | [Air quality monitoring over South Africa](https://dataspace.copernicus.eu/gallery/2022-1-21-air-quality-monitoring-over-south-africa) | Copernicus Data Space Ecosystem gallery | Portal terms |
| `atmosphere/atmosphere-04.webp` | [Quarterly Sentinel-2 mosaic of Europe](https://dataspace.copernicus.eu/gallery/2022-10-1-quarterly-sentinel-2-mosaic-europe) | Copernicus Data Space Ecosystem gallery | Portal terms |

"Portal terms" refers to section 3 of the [Copernicus Data Space Ecosystem terms and conditions](https://dataspace.copernicus.eu/terms-and-conditions). The Sentinel data themselves are free and open under the [legal notice on the use of Copernicus Sentinel data](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice). The other contents of the portal, images included, are for non-commercial use, and the terms grant no right to redistribute them. A scene can be exported again from the [Copernicus Browser](https://browser.dataspace.copernicus.eu/) and used with the notice "Contains modified Copernicus Sentinel data [year]".

The screenshots in `docs/screenshots/` were taken from the online version with only `forests-01`, `forests-02` and `forests-03` loaded, so they show only these images and follow their licences.

The placeholders are made by `scripts/generate-placeholders.py` with the colour palettes the app already uses for its procedural textures (`src/visual/SatelliteLayer.js`). Each one carries the label "Placeholder image, see CREDITS.md".

## Climate data

`public/data/climate-data.json` holds four annual series, up to 2025. The values were chosen and rounded for the sonification. They follow the trend of the datasets the app names as its sources without reproducing them, and some points differ from the current versions of those datasets. For research, download the original series.

| Series | Points | From | Unit in the file | Source named in the app |
|---|---|---|---|---|
| Global temperature | 44 | 1950 | °C anomaly against 1951-1980 | [NASA GISS Surface Temperature Analysis](https://data.giss.nasa.gov/gistemp/) |
| Atmospheric CO₂ | 34 | 1958 | ppm | [NOAA Global Monitoring Laboratory, Mauna Loa](https://gml.noaa.gov/ccgg/trends/) |
| Arctic sea ice, September | 32 | 1979 | million km² | [NSIDC Sea Ice Index](https://nsidc.org/data/g02135) |
| Global mean sea level | 25 | 1993 | mm above 1993 | [Copernicus Marine Service](https://marine.copernicus.eu/) |

## Texts

The short texts that appear over the images come from `public/data/fallback-texts.json`, in Italian and English, and from the captions written in `src/modes/AutoPerformanceMode.js`.

## Software and fonts

- [three.js](https://threejs.org/), MIT licence, and [Vite](https://vite.dev/), MIT licence.
- EB Garamond, DM Sans and JetBrains Mono, loaded at run time from Google Fonts under the SIL Open Font License. They are not part of this repository.

## References in the app

- Schumann, W. O. (1952). Über die strahlungslosen Eigenschwingungen einer leitenden Kugel, die von einer Luftschicht und einer Ionosphärenhülle umgeben ist. *Zeitschrift für Naturforschung A*, 7(2), 149-154. https://doi.org/10.1515/zna-1952-0202
- Nickolaenko and Hayakawa (2002). *Resonances in the Earth-Ionosphere Cavity*. Kluwer Academic Publishers.
