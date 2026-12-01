# Opening-world imagery

Ember uses lunar color and height data. Pelagos uses original terrain, a separate cloud shell, ocean glints and directional atmospheric scattering. The materials are artistic interpretations for this fictional system.

Cinder Rift is a fictional volcanic feature added to Ember. Its obsidian spires, branching molten chambers, talus and light are original procedural artwork for Orbital. The underlying global color and elevation come from the lunar sources below.

The rift’s broken crust drifts across the molten floor. Small rock fragments rise from three vents and cool as they fall. All geometry, movement and material patterns are generated locally. The visual reference for cooling spatter was P. Nadeau’s photograph for the Hawaiian Volcano Observatory. [USGS reference photograph and notes](https://www.usgs.gov/media/images/june-17-2023-nighttime-view-spattering-within-halemaumau)

## Lunar color and elevation

NASA’s CGI Moon Kit supplies co-registered global, equirectangular maps in selenographic longitude and latitude. North is at the top, east is to the right, 0° longitude is at the horizontal center, and ±180° is at the seam. Both local maps retain the source extents, orientation and phase. Give both maps identical UVs, repeat and offset. [NASA CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/)

**Credit requested by the source is “NASA’s Scientific Visualization Studio.”** Ernie Wright produced the visualization from LRO data. The color source is the LROC team's Hapke-normalized Wide Angle Camera mosaic. NASA filled the color mosaic’s missing polar latitudes with LRO laser-albedo observations. The elevation source is the Lunar Orbiter Laser Altimeter (LOLA). NASA’s usage guidelines permit the use of NASA-provided texture maps in computer graphical simulations and ask users to acknowledge the source. [NASA item credits](https://svs.gsfc.nasa.gov/4720/) · [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)

- `lunar-albedo.webp` is the full 2048 × 1024 official 2025 sRGB color preview transcoded from JPEG to WebP quality 80. It occupies 249,496 bytes. Configure it as an sRGB color map. Its subtle color variation is part of the photographic product. [Original NASA color map](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg)
- `lunar-height.webp` uses the complete 1440 × 720 four-samples-per-degree, unsigned 16-bit LOLA raster, quantized to eight linear grayscale bits and encoded as lossless WebP. It occupies 440,662 bytes. Configure it as linear scalar data. The three decoded color channels are identical, and the red channel preserves every quantized value. [Original NASA LOLA elevation](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_4_uint.tif)

The NASA unsigned source sample converts to elevation above the 1,737,400 m reference radius as `sourceSample × 0.5 − 10,000` metres. The observed full-source range is −8,878.5 to +10,504 m. The delivered WebP uses `elevationMetres = 22,000 × normalizedRed − 11,000`, so brighter terrain is higher. Verified maximum quantization error is 43.14 m. No spatial averaging was needed. For a unit-radius Three.js mesh, physically scaled displacement uses `displacementScale = 22,000 / 1,737,400` and `displacementBias = −11,000 / 1,737,400`. Bump sampling from the same height field can supply terrain shading at scales smaller than the mesh triangles.

## Pelagos cloud layer

The separate cloud texture comes from the **Clouds** map in NASA Earth Observatory’s 2002 *Blue Marble* collection. NASA combined two days of visible-light cloud observations and a third day of thermal infrared observations over the poles. Reto Stöckli produced the project’s cloud imagery at NASA Goddard Space Flight Center. [NASA project, description and credits](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) · [Individual source JPEG](https://assets.science.nasa.gov/content/dam/science/esd/eo/content-feature/bluemarble/images/cloud_combined_2048.jpg)

Suggested Guide credit is **Cloud imagery · NASA Goddard Space Flight Center / Reto Stöckli**. NASA Earth Science permits reuse of its original imagery and asks for source acknowledgment. NASA’s media guidelines include texture maps in computer graphical simulations. [NASA Earth FAQ](https://science.nasa.gov/earth/faq/) · [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)

`pelagos-clouds.webp` is a 2048 × 1024 grayscale WebP (496,468 bytes). The source RGB channels were identical. The red channel alone was encoded as a grayscale WebP at quality 84, preserving the original projection and tonal scale. The source and result both span 0–255. The mean sample difference is 2.22 levels or less. Use a normalized channel as the shader’s dimensionless cloud-coverage mask, with black clear and white dense. The simulation can choose how that coverage controls opacity and shadow transmission.

The source is a complete equirectangular longitude–latitude map, north up, east right, Greenwich centered and the antimeridian on the side seam. Use a scalar data texture with consistent UV transforms for drifting clouds and their shadows.
