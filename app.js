/**
 * MASTER DEMO - WEBGIS BOOTCAMP (SESI 1 & 2)
 * Implementasi Multi-Geometri: Point, Line, Polygon.
 * 
 * File ini berisi logika utama untuk:
 * 1. Inisialisasi peta MapLibre.
 * 2. Pengambilan data dari berbagai API remote.
 * 3. Render data spasial ke dalam layer peta.
 * 4. Interaktivitas (Popup, Filter, Perubahan Style On-the-fly).
 */

// Konfigurasi style peta dasar (basemap) dari MAPID
const MAPID_STYLES = {
    street: 'https://basemap.mapid.io/styles/street-2d-building/style.json?key=69a8edeffdb1d3dbc8b3022c',
    dark: 'https://basemap.mapid.io/styles/dark/style.json?key=69a8edeffdb1d3dbc8b3022c',
    satellite: 'https://basemap.mapid.io/styles/satellite/style.json?key=69a8edeffdb1d3dbc8b3022c'
};

// Daftar API Endpoint untuk masing-masing geometri
// API_POINT: Data Apartemen (Titik/Point)
const API_POINT = 'https://geoserver.mapid.io/layers_new/get_layer?api_key=7b8019aa264248e89e3fd5b27253132f&layer_id=69a8e89585b8fcd48e3e4cc1&project_id=69a8e76f6c69e62528d7b272';
// API_POLYGON: Data Batas Administrasi (Area/Polygon)
const API_POLYGON = 'https://geoserver.mapid.io/layers_new/get_layer?api_key=7b8019aa264248e89e3fd5b27253132f&layer_id=69a9728d6c69e62528f708ec&project_id=69a8e76f6c69e62528d7b272';
// URL_LINE: Data Drainase (Garis/Line) dari Geodata Bandung
const URL_LINE = 'https://geodata.bandung.go.id/geoserver/ows?service=WFS&version=1.0.0&request=GetFeature&typename=geonode%3ADrainase_2022&outputFormat=json&srs=EPSG%3A4326&srsName=EPSG%3A4326';

// Variabel penampung data (Buffer) agar tidak perlu fetch berulang kali
let dataPoint = null;
let dataPolygon = null;
let dataLine = null;
let dataExtraPoints = null;
const LOCAL_EXTRA = './additional_points.geojson';

/**
 * [Slide 8] Map Initialization
 * Membuat instance peta utama dalam elemen HTML dengan id 'map'.
 * Menentukan style awal, pusat koordinat (Bandung), dan level zoom.
 */
const map = new maplibregl.Map({
    container: 'map',
    style: MAPID_STYLES.street,
    center: [107.6184, -6.9238],
    zoom: 12
});

// Menambahkan kontrol navigasi (Zoom In/Out, Kompas) di pojok kanan atas
map.addControl(new maplibregl.NavigationControl(), 'top-right');

/**
 * [Slide 9] Multi-Source Fetching
 * Fungsi asinkron untuk mengambil semua data dari berbagai API secara bersamaan.
 * Menggunakan Promise.all untuk efisiensi waktu (fetch paralel).
 */
async function syncAllData() {
    try {
        console.log("Syncing multi-geometry data...");
        // Melakukan request ke endpoint sekaligus (termasuk file lokal tambahan)
        const [resPoint, resPoly, resLine, resExtra] = await Promise.all([
            fetch(API_POINT),
            fetch(API_POLYGON),
            fetch(URL_LINE),
            fetch(LOCAL_EXTRA)
        ]);

        // Mengonversi response menjadi objek JSON
        dataPoint = await resPoint.json();
        dataPolygon = await resPoly.json();
        dataLine = await resLine.json();
        dataExtraPoints = await resExtra.json();
        
        // Setelah data siap, panggil fungsi untuk menampilkan geometri di peta
        renderGeometries();
    } catch (e) {
        console.error("Data synchronization failed:", e);
    }
}

/**
 * [Slide 10-12] Dynamic Layer Rendering
 * Logika kompleks untuk menambahkan Source dan Layer ke peta MapLibre.
 * Menggunakan pengecekan '!map.getSource' untuk mencegah error duplikasi resource.
 */
function renderGeometries() {
    // 1. Polygon Layer (Batas Administrasi)
    if (dataPolygon && !map.getSource('poly-source')) {
        map.addSource('poly-source', { type: 'geojson', data: dataPolygon });
        map.addLayer({
            id: 'poly-layer',
            type: 'fill', // Tipe fill untuk area
            source: 'poly-source',
            paint: {
                'fill-color': '#3b82f6',
                'fill-opacity': 0.3, // Transparansi area
                'fill-outline-color': '#1d4ed8' // Garis tepi area
            }
        });
    }

    // 2. Line Layer (Drainase)
    if (dataLine && !map.getSource('line-source')) {
        map.addSource('line-source', { type: 'geojson', data: dataLine });
        map.addLayer({
            id: 'line-layer',
            type: 'line', // Tipe line untuk garis
            source: 'line-source',
            layout: { 'line-join': 'round', 'line-cap': 'round' }, // Membuat ujung & sambungan garis halus
            paint: {
                'line-color': '#3b82f6',
                'line-width': 1.5,
                'line-opacity': 0.7
            }
        });
    }

    // 3. Point Layer (Apartemen) dengan Expression
    if (dataPoint && !map.getSource('point-source')) {
        map.addSource('point-source', { type: 'geojson', data: dataPoint });
        map.addLayer({
            id: 'point-layer',
            type: 'circle', // Tipe circle untuk titik
            source: 'point-source',
            paint: {
                /**
                 * Expression Interpolate: Mengubah ukuran radius berdasarkan level zoom.
                 * Jika zoom 10 -> radius 2px, Jika zoom 16 -> radius 12px.
                 */
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 16, 12],
                /**
                 * Expression Match: Memberi warna berbeda berdasarkan atribut 'KECAMATAN'.
                 * Jika 'LENGKONG' -> Biru, Jika 'COBLONG' -> Merah, Selain itu -> Abu-abu.
                 */
                'circle-color': [
                  'match', ['get', 'KECAMATAN'],

                  'UJUNGBERUNG', '#22c55e',        // Hijau terang
                  'SUKAJADI', '#f97316',           // Oranye
                  'LENGKONG', '#3b82f6',           // Biru
                  'KIARACONDONG', '#e11d48',       // Merah tua
                  'ARCAMANIK', '#14b8a6',          // Toska
                  'COBLONG', '#ef4444',            // Merah
                  'CIDADAP', '#8b5cf6',            // Ungu
                  'CICENDO', '#0ea5e9',            // Biru muda
                  'ANDIR', '#f59e0b',              // Kuning-oranye
                  'BANDUNG KIDUL', '#10b981',      // Hijau emerald
                  'CIBEUNYING KIDUL', '#6366f1',   // Indigo
                  'BUAHBATU', '#84cc16',           // Hijau lime
                  'BOJONGLOA KIDUL', '#d946ef',    // Magenta
                  'SUMUR BANDUNG', '#06b6d4',      // Cyan
                  'SUKASARI', '#a855f7',           // Ungu violet
                  'BANDUNG WETAN', '#f43f5e',      // Pink kemerahan

                  '#64748b'                        // Warna default (abu-abu) jika tidak ada kecamatan yang cocok
                ],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': 'white'
            }
        });
    }
    // 4. Additional Points (Local) - sebagai sumber data titik lain untuk tugas
    if (dataExtraPoints && !map.getSource('extra-point-source')) {
        map.addSource('extra-point-source', { type: 'geojson', data: dataExtraPoints });
        map.addLayer({
            id: 'extra-point-layer',
            type: 'circle',
            source: 'extra-point-source',
            paint: {
                'circle-radius': 6,
                'circle-color': '#ff0066',
                'circle-opacity': 0.9,
                'circle-stroke-width': 1,
                'circle-stroke-color': 'white'
            }
        });
        // Label layer for extra points (optional visibility toggle)
        map.addLayer({
            id: 'extra-point-label',
            type: 'symbol',
            source: 'extra-point-source',
            layout: {
                'text-field': ['get', 'name'],
                'text-size': 12,
                'text-offset': [0, 1.1],
                'visibility': 'visible'
            },
            paint: {
                'text-color': '#0f172a'
            }
        });
    }
    
    // Aktifkan event klik dan popup setelah layer dirender
    setupMapEvents();
}

/**
 * [Slide 17] Persistent Style Handling
 * Event ini sangat penting karena saat 'setStyle' (ganti basemap), semua layer kustom akan terhapus.
 * listener 'style.load' memastikan data akan dimuat ulang setiap kali basemap berubah.
 */
map.on('style.load', () => {
    // Jika data sudah ada di memory (buffer), langsung render tanpa fetch ulang
    if (dataPoint && dataPolygon && dataLine) {
        renderGeometries();
    } else {
        // Jika pertama kali dimuat, panggil fetch data
        syncAllData();
    }
});

// FUNGSI INTERAKTIF GLOBAL (Dapat dipanggil dari HTML)

/**
 * updateStyle: Mengganti Basemap Peta.
 * Juga menangani status aktif tombol di UI agar user tahu basemap mana yang sedang dipilih.
 */
window.updateStyle = (styleKey) => {
    map.setStyle(MAPID_STYLES[styleKey]);
    
    // Perbarui tampilan tombol UI
    document.querySelectorAll('[id^="btn-"]').forEach(b => {
        b.classList.remove('bg-blue-600', 'text-white');
        b.classList.add('bg-slate-50', 'text-slate-500');
    });
    const active = document.getElementById(`btn-${styleKey}`);
    if (active) active.classList.add('bg-blue-600', 'text-white');
    
    /**
     * Memanggil syncAllData() di sini sebenarnya dipicu kembali oleh operator 'style.load',
     * namun penambahan eksplisit di sini memastikan data dirender ulang secara sinkron.
     */
    syncAllData();
};

/**
 * toggleLayer: Menghidupkan/Mematikan visibilitas sebuah layer.
 * Mengatur property 'visibility' pada MapLibre (visible/none).
 * Juga memperbarui icon "Mata" di UI (meredup jika OFF).
 */
window.toggleLayer = (layerId) => {
    const visibility = map.getLayoutProperty(layerId, 'visibility') || 'visible';
    const nextState = visibility === 'visible' ? 'none' : 'visible';
    map.setLayoutProperty(layerId, 'visibility', nextState);
    
    // Logika UI: Mengubah transparansi tombol ikon mata berdasarkan status visibilitas
    const btn = document.getElementById(`toggle-${layerId}`);
    if (btn) {
        if (nextState === 'none') {
            btn.classList.add('opacity-40');
            btn.classList.remove('text-indigo-600', 'text-amber-600');
            btn.classList.add('text-slate-400');
        } else {
            btn.classList.remove('opacity-40', 'text-slate-400');
            // Mengembalikan warna primer ikon sesuai grup geometrinya
            if (layerId.includes('point') || layerId.includes('poly')) btn.classList.add('text-indigo-600');
            if (layerId.includes('line')) btn.classList.add('text-amber-600');
        }
    }
};

/**
 * applyFilter: Memfilter data pada point-layer.
 * Menggunakan operator '==' pada properti 'KECAMATAN' atau atribut lainnya.
 */
window.applyFilter = (key, val) => {
    if (val === 'all') map.setFilter('point-layer', null); // Tampilkan semua jika val 'all'
    else map.setFilter('point-layer', ['==', ['get', key], val]);
};

/**
 * setPaint: Mengubah properti visual (paint property) secara real-time.
 * Digunakan untuk mengganti warna atau opacity via slider/color picker.
 */
window.setPaint = (layerId, prop, val) => {
    map.setPaintProperty(layerId, prop, val);
};

/**
 * [Slide 15] Universal Popups
 * Mengatur interaksi klik pada semua layer (Point, Line, Poly).
 * Menampilkan informasi atribut yang berbeda-beda tergantung ketersediaan data (NAMA_JALAN, ALAMAT, dll).
 */
function setupMapEvents() {
    const layers = ['point-layer', 'poly-layer', 'line-layer', 'extra-point-layer', 'extra-point-label'];
    
    layers.forEach(lyr => {
        // Event saat layer diklik
        map.on('click', lyr, (e) => {
            const p = e.features[0].properties; // Mengambil data atribut dari fitur yang diklik
            const geom = e.features[0].geometry;
            // Menentukan lokasi popup: Jika Point pakai koordinat aslinya, jika lain pakai lokasi kursor saat klik.
            const coords = geom.type === 'Point' ? geom.coordinates.slice() : e.lngLat;

            // Template HTML untuk isi dalam Popup
            const html = `
                <div class="p-3">
                    <h5 class="text-xs font-black text-slate-800 uppercase mb-1">${lyr.replace('-layer','')} DATA</h5>
                    <hr class="mb-2">
                    <p class="text-[11px] font-bold text-blue-600">${p.NAMA || p.name || p.NAMA_JALAN || p.KABKOT || 'Objek Tanpa Nama'}</p>
                    <p class="text-[10px] text-slate-500 mt-1">${p.ALAMAT || p.highway || (p.PJG_RUAS ? 'Panjang: ' + p.PJG_RUAS + ' m' : '-')}</p>
                </div>
            `;

            // Membuat dan menampilkan instance Popup MapLibre
            new maplibregl.Popup({ offset: 10, closeButton: true })
                .setLngLat(coords)
                .setHTML(html)
                .addTo(map);
        });

        // Mengubah kursor menjadi pointer saat menyentuh objek (mouseenter)
        map.on('mouseenter', lyr, () => { map.getCanvas().style.cursor = 'pointer'; });
        // Mengembalikan kursor saat keluar dari objek (mouseleave)
        map.on('mouseleave', lyr, () => { map.getCanvas().style.cursor = ''; });
    });
}
