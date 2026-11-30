// =====================================================================
// Aplikasi Geospasial Interaktif GEE
// Estimasi Aboveground Biomass Density (AGBD) - Sulawesi Selatan 2020
// =====================================================================


// =====================================================================
// 1. Menentukan Area of Interest (AOI)
// =====================================================================
var aoi_gaul = ee.FeatureCollection('FAO/GAUL/2015/level1');

print('Daftar properti:', aoi_gaul.first().propertyNames());

var indonesia = aoi_gaul.filter(
  ee.Filter.eq('ADM0_NAME', 'Indonesia')
);

print(
  'Daftar Provinsi di Indonesia:',
  indonesia.aggregate_array('ADM1_NAME')
);

var aoi_sul_sel = aoi_gaul.filter(
  ee.Filter.eq('ADM1_NAME', 'Sulawesi Selatan')
).geometry();

print('Geometri AOI Sulawesi Selatan:', aoi_sul_sel);

Map.addLayer(aoi_sul_sel, {}, 'South Sulawesi Province');
Map.centerObject(aoi_sul_sel, 7);


// =====================================================================
// 2. Mengidentifikasi Area Hutan Menggunakan MODIS Land Cover
// =====================================================================
var modis_lc = ee.ImageCollection('MODIS/061/MCD12Q1')
  .filterDate('2020-01-01', '2021-01-01')
  .select('LC_Type1')
  .first()
  .clip(aoi_sul_sel);

var vis_params = {
  min: 1,
  max: 17,
  palette: [
    '05450a',  // 1 Evergreen Needleleaf Forest
    '086a10',  // 2 Evergreen Broadleaf Forest
    '54a708',  // 3 Deciduous Needleleaf Forest
    '78d203',  // 4 Deciduous Broadleaf Forest
    '009900',  // 5 Mixed Forest
    'c6b044',  // 6 Closed Shrublands
    'dcd159',  // 7 Open Shrublands
    'dade48',  // 8 Woody Savannas
    'fbff13',  // 9 Savannas
    'b6ff05',  // 10 Grasslands
    '27ff87',  // 11 Permanent Wetlands
    'c24f44',  // 12 Croplands
    'a5a5a5',  // 13 Urban and Built-up
    'ff6d4c',  // 14 Cropland/Natural Vegetation Mosaic
    '69fff8',  // 15 Snow and Ice
    'f9ffa4',  // 16 Barren or Sparsely Vegetated
    '1c0dff'   // 17 Water Bodies
  ]
};

Map.addLayer(modis_lc, vis_params, 'MODIS Land Cover 2020');
Map.centerObject(aoi_sul_sel, 7);


// =====================================================================
// 3. Membuat Forest Mask
// =====================================================================
var forest_mask = modis_lc.gte(1)
  .and(modis_lc.lte(5))
  .rename('Forest');

Map.addLayer(forest_mask, {}, 'Forest Mask');


// =====================================================================
// 4. Melakukan Masking Area Non-Hutan
// =====================================================================
var forest_only = modis_lc.updateMask(forest_mask);

Map.addLayer(forest_only, {'palette': '006400'}, 'Forest Only');


// =====================================================================
// 5. Mengubah Raster Hutan Menjadi Vektor
// =====================================================================
var forest_aoi = forest_only.reduceToVectors({
  geometry: aoi_sul_sel,
  scale: 500,
  geometryType: 'polygon',
  eightConnected: true,
  labelProperty: 'class',
  maxPixels: 1e13
});

var forest_aoi = forest_aoi.geometry();

Map.addLayer(forest_aoi, {}, 'Forest AOI');


// =====================================================================
// 6. Mengambil Data Referensi GEDI AGBD
// =====================================================================
var gedi_ds = ee.Image('LARSE/GEDI/GEDI04_B_002')
  .select('MU')
  .rename('AGBD')
  .clip(forest_aoi);

var gedi_layer = ui.Map.Layer(
  gedi_ds,
  {min: 0, max: 600, palette: ['ffffb2','fecc5c','fd8d3c','f03b20','bd0026']},
  'GEDI ABGD (Mg/ha)', true, 1
);

Map.layers().add(gedi_layer);

print(gedi_ds, 'gedi-ds');
print(gedi_ds.projection(), 'GEDI Projection');


// =====================================================================
// 7. Mengambil Google Satellite Embedding
// =====================================================================
var embedding = ee.ImageCollection('GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL')
  .filterDate('2020-01-01', '2021-01-01')
  .filterBounds(aoi_sul_sel)
  .mosaic()
  .clip(forest_aoi);

print(embedding, 'Embedding Bands');

var vis_embb = {
  bands: ['A00', 'A01', 'A02'],
  min: 0,
  max: 0.3
};

Map.addLayer(embedding, vis_embb, 'Google Satellite Embedding');


// =====================================================================
// 8. Menyamakan Proyeksi dan Skala Spasial Embedding dengan GEDI
// =====================================================================
var resample1km = function(image) {

  var projection = gedi_ds.projection();

  var resample = image.reproject({
    crs: projection,
    scale: gedi_ds.projection().nominalScale()
  });

  return ee.Image(
    resample.copyProperties(
      image,
      ['system:time_start', 'system:time_end']
    )
  );
};

var embedding_1km = resample1km(embedding);

Map.addLayer(
  embedding_1km,
  vis_embb,
  'Satellite Embedding 1km'
);


// =====================================================================
// 9. Menyiapkan Data Training dan Testing
// =====================================================================
var predictor_bands = embedding_1km.bandNames();
var predictor = embedding_1km.select(predictor_bands);
var target = gedi_ds;

var stack = predictor.addBands(target);
print('Stack dataset:', stack);

var samples = stack.sample({
  region: forest_aoi,
  projection: gedi_ds.projection(),
  numPixels: 10000,
  seed: 42,
  geometries: false,
  tileScale: 8,
  dropNulls: true
});

print('Total samples:', samples.size());
print('Sample data:', samples.limit(5));

var samplesRandom = samples.randomColumn('random', 42);

var training = samplesRandom.filter(ee.Filter.lt('random', 0.7));
var testing = samplesRandom.filter(ee.Filter.gte('random', 0.7));

print('Training samples:', training.size());
print('Testing samples:', testing.size());


// =====================================================================
// 10. Melatih Random Forest Regression
// =====================================================================
var nTrees = 500;
var variablesPerSplit = 8;

var rfModel = ee.Classifier.smileRandomForest({
  numberOfTrees: nTrees,
  variablesPerSplit: variablesPerSplit,
  seed: 42
}).setOutputMode('REGRESSION');

var trainedRF = rfModel.train({
  features: training,
  classProperty: 'AGBD',
  inputProperties: predictor_bands
});

print('Random Forest Model:', trainedRF);


// =====================================================================
// 11. Evaluasi Model
// =====================================================================
var testPrediction = testing.classify(trainedRF, 'predicted');

var meanObserved = ee.Number(testPrediction.aggregate_mean('AGBD'));

var evaluation = testPrediction.map(function(feature) {
  var observed = ee.Number(feature.get('AGBD'));
  var predicted = ee.Number(feature.get('predicted'));
  var error = observed.subtract(predicted);

  return feature.set({
    squaredError: error.pow(2),
    squaredTotal: observed.subtract(meanObserved).pow(2)
  });
});

var SSE = ee.Number(evaluation.aggregate_sum('squaredError'));
var SST = ee.Number(evaluation.aggregate_sum('squaredTotal'));

var R2 = ee.Number(1).subtract(SSE.divide(SST));

var RMSE = SSE.divide(evaluation.size()).sqrt();

var correlation = evaluation.reduceColumns({
  reducer: ee.Reducer.pearsonsCorrelation(),
  selectors: ['AGBD', 'predicted']
});

print('Number of Trees:', nTrees);
print('Variables per Split:', variablesPerSplit);
print('Testing R²:', R2);
print('Testing RMSE:', RMSE);
print('Pearson r:', correlation.get('correlation'));


// =====================================================================
// 12. Menghitung Feature Importance
// =====================================================================
var importance = ee.Dictionary(
  trainedRF.explain().get('importance')
);

print('Feature Importance:', importance);


// =====================================================================
// 13. Spatial Inference
// =====================================================================
var biomassPrediction = predictor
  .classify(trainedRF)
  .rename('AGBD_Prediction');

var agb_layer = ui.Map.Layer(
  biomassPrediction,
  {min: 0, max: 600, palette: ['ffffcc','c2e699','78c679','31a354','006837']},
  'AGBD Estimate (Mg/ha)', false, 1
);

Map.layers().add(agb_layer);


// =====================================================================
// 14. Menghitung Statistik Distribusi AGBD
// =====================================================================
var agbd_stats = biomassPrediction.reduceRegion({
  reducer: ee.Reducer.mean()
    .combine({
      reducer2: ee.Reducer.stdDev(),
      sharedInputs: true
    })
    .combine({
      reducer2: ee.Reducer.minMax(),
      sharedInputs: true
    })
    .combine({
      reducer2: ee.Reducer.median(),
      sharedInputs: true
    }),
  geometry: forest_aoi,
  scale: gedi_ds.projection().nominalScale(),
  maxPixels: 1e10,
  tileScale: 8
});

print('AGBD stock distribution stats:', agbd_stats);


// =====================================================================
// 15. Menampilkan Grafik pada Console
// =====================================================================
print(ui.Chart.feature.byFeature({
  features: testPrediction, xProperty: 'AGBD', yProperties: ['predicted']
}).setChartType('ScatterChart').setOptions({
  title: 'Observed vs Predicted AGBD (Test Set)',
  hAxis: {title: 'Observed AGBD (Mg/ha)'}, vAxis: {title: 'Predicted AGBD (Mg/ha)'},
  legend: {position: 'none'}, pointSize: 4, colors: ['#1a73e8'],
  trendlines: {0: {type: 'linear', color: '#e53935', lineWidth: 1.5, opacity: 0.8}}
}));


// =====================================================================
// 16. UI - Google Earth Engine
// =====================================================================

// ---------------------------------------------------------------------
// 16.2 Left Sidebar
// ---------------------------------------------------------------------

// 16.2.1 Membuat panel utama
var leftPanel = ui.Panel({
  layout: ui.Panel.Layout.flow('vertical'),
  style : {width: '300px', padding: '12px', backgroundColor: 'white'}
});

// 16.2.2 Menambahkan identitas aplikasi
leftPanel.add(ui.Label('Forest Aboveground Biomass Density (ABGD)',
              {fontWeight: 'bold', fontSize: '16px', margin: '0 0 2px 0'}));
leftPanel.add(ui.Label('loper34 — 2020',
              {fontSize: '12px', color: '#444', margin: '0 0 2px 0'}));
leftPanel.add(ui.Label('Satellite Embedding V1 + GEDI L4B + MCD12Q1.061 MODIS | RF Regressor',
              {fontSize: '11px', color: '#666', margin: '0 0 6px 0'}));
leftPanel.add(ui.Label('loper34',
              {fontSize: '11px', margin: '0'}));
leftPanel.add(ui.Label('github.com/loper34',
              {fontSize: '11px', color: '#1a73e8', margin: '0 0 4px 0'}));

// 16.2.3 Membuat garis pemisah
leftPanel.add(ui.Label('', {height: '1px', backgroundColor: '#ccc',
              margin: '8px 0', stretch: 'horizontal'}));

// 16.2.3 Membuat daftar layer dengan checkbox
leftPanel.add(ui.Label('Layers',
              {fontWeight: 'bold', fontSize: '13px', margin: '0 0 4px 0'}));

for (var i = 0; i < Map.layers().length(); i++) {
  (function(idx) {
    var layer = Map.layers().get(idx);
    var cb = ui.Checkbox({
      label: layer.getName(), value: layer.getShown(),
      style: {fontSize: '11px', margin: '2px 0'}
    });
    cb.onChange(function(checked) { layer.setShown(checked); });
    leftPanel.add(cb);
  })(i);
}

leftPanel.add(ui.Label('', {height: '1px', backgroundColor: '#ccc',
              margin: '8px 0', stretch: 'horizontal'}));

// 16.2.4 Membuat legenda AGBD hasil estimasi
leftPanel.add(ui.Label('AGBD (Mg/ha)',
              {fontWeight: 'bold', fontSize: '12px', margin: '0 0 4px 0'}));
leftPanel.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('longitude').unitScale(-180, 180)
            .visualize({min: 0, max: 1,
                        palette: ['ffffcc','c2e699','78c679','31a354','006837']}),
  params: {bbox: [-180, -1, 180, 1], dimensions: '256x16'},
  style: {stretch: 'horizontal', height: '16px', margin: '0', padding: '0'}
}));
leftPanel.add(ui.Panel([
  ui.Label('0', {fontSize: '10px', margin: '2px 0'}),
  ui.Label('150', {fontSize: '10px', margin: '2px 0', stretch: 'horizontal', textAlign: 'center'}),
  ui.Label('300', {fontSize: '10px', margin: '2px 0', stretch: 'horizontal', textAlign: 'center'}),
  ui.Label('600+', {fontSize: '10px', margin: '2px 0'})
], ui.Panel.Layout.flow('horizontal'), {stretch: 'horizontal'}));

// 16.2.5 Membuat legenda GEDI
leftPanel.add(ui.Label('GEDI AGBD (Mg/ha)',
              {fontWeight: 'bold', fontSize: '12px', margin: '0 0 4px 0'}));
leftPanel.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('longitude').unitScale(-180, 180)
            .visualize({min: 0, max: 1,
                        palette: ['ffffb2','fecc5c','fd8d3c','f03b20','bd0026']}),
  params: {bbox: [-180, -1, 180, 1], dimensions: '256x16'},
  style: {stretch: 'horizontal', height: '16px', margin: '0', padding: '0'}
}));
leftPanel.add(ui.Panel([
  ui.Label('0', {fontSize: '10px', margin: '2px 0'}),
  ui.Label('150', {fontSize: '10px', margin: '2px 0', stretch: 'horizontal', textAlign: 'center'}),
  ui.Label('300', {fontSize: '10px', margin: '2px 0', stretch: 'horizontal', textAlign: 'center'}),
  ui.Label('600+', {fontSize: '10px', margin: '2px 0'})
], ui.Panel.Layout.flow('horizontal'), {stretch: 'horizontal'}));

leftPanel.add(ui.Label('', {height: '1px', backgroundColor: '#ccc',
              margin: '8px 0', stretch: 'horizontal'}));

// 16.2.6 Membuat slider untuk mengatur opacity layer
leftPanel.add(ui.Label('AGBD (Mg/ha) Layer Opacity',
              {fontWeight: 'bold', fontSize: '12px', margin: '0 0 2px 0'}));
leftPanel.add(ui.Slider({
  min: 0, max: 1, value: 1, step: 0.05,
  onChange: function(v) { agb_layer.setOpacity(v); },
  style: {stretch: 'horizontal'}
}));
leftPanel.add(ui.Label('GEDI AGBD Layer Opacity',
              {fontWeight: 'bold', fontSize: '12px', margin: '0 0 2px 0'}));
leftPanel.add(ui.Slider({
  min: 0, max: 1, value: 1, step: 0.05,
  onChange: function(v) { gedi_layer.setOpacity(v); },
  style: {stretch: 'horizontal'}
}));

leftPanel.add(ui.Label('', {height: '1px', backgroundColor: '#ccc',
              margin: '8px 0', stretch: 'horizontal'}));

// 16.2.7 Membuat Pixel Inspector
//Membuat panel informasi
leftPanel.add(ui.Label('Pixel Inspector',
              {fontWeight: 'bold', fontSize: '13px', margin: '0 0 4px 0'}));

var inspectorContent = ui.Panel({
  layout: ui.Panel.Layout.flow('vertical'), style: {margin: '0'}
});
inspectorContent.add(ui.Label('Click anywhere on the map to inspect.',
              {fontSize: '11px', color: '#888'}));
leftPanel.add(inspectorContent);

// Mengaktifkan klik pada peta
Map.style().set('cursor', 'crosshair');
Map.onClick(function(coords) {
  inspectorContent.clear();
  inspectorContent.add(ui.Label(
    'Lon: ' + coords.lon.toFixed(5) + '  Lat: ' + coords.lat.toFixed(5),
    {fontSize: '10px', color: '#555', margin: '0 0 4px 0'}
  ));
  inspectorContent.add(ui.Label('Sampling...', {fontSize: '11px', color: '#888'}));

  // Membuat titik dan menggabungkan citra
  var point     = ee.Geometry.Point([coords.lon, coords.lat]);
  var sampleImg = embedding_1km
                    .addBands(biomassPrediction)
                    .addBands(gedi_ds);

  // Mengambil nilai piksel dengan reduceRegion
  sampleImg.reduceRegion({
    reducer: ee.Reducer.first(), geometry: point, crs: gedi_ds.projection(), scale: gedi_ds.projection().nominalScale()
  }).evaluate(function(vals) {
    // Memperbarui panel dan memeriksa ketersediaan data
    inspectorContent.clear();
    inspectorContent.add(ui.Label(
      'Lon: ' + coords.lon.toFixed(5) + '  Lat: ' + coords.lat.toFixed(5),
      {fontSize: '10px', color: '#555', margin: '0 0 4px 0'}
    ));
    if (!vals || vals['AGBD_Prediction'] === null || vals['AGBD_Prediction'] === undefined) {
      inspectorContent.add(ui.Label('No AGBD data at this location.',
                    {fontSize: '11px', color: '#c00'}));
      return;
    }
    // Menampilkan AGBD hasil estimasi
    inspectorContent.add(ui.Label(
      'AGBD Estimation: ' + (vals['AGBD_Prediction'] !== null ? vals['AGBD_Prediction'].toFixed(2) : 'n/a') + ' Mg/ha',
      {fontSize: '12px', fontWeight: 'bold', color: '#980043', margin: '0 0 2px 0'}
    ));

    // Menampilkan nilai GEDI AGBD
    inspectorContent.add(ui.Label(
      'GEDI AGBD: ' +
      (vals['AGBD'] !== null && vals['AGBD'] !== undefined
        ? vals['AGBD'].toFixed(2) + ' Mg/ha'
        : 'No Data'),
      {fontSize: '12px', fontWeight: 'bold', color: '#31a354', margin: '0 0 2px 0'}
    ));
    
    // Menampilkan nilai seluruh band Satellite Embedding
    var bands = embedding_1km.bandNames();

    bands.evaluate(function(bandNames) {

      bandNames.forEach(function(b) {

        var v = vals[b];

        var display = (v === null || v === undefined) ? 'n/a' :
                      (Math.abs(v) < 0.001 && v !== 0 ?
                      v.toExponential(2) : v.toFixed(4));

        inspectorContent.add(ui.Label(
          b + ': ' + display,
          {fontSize: '10px', margin: '1px 0'}
        ));

      });

    });

  });
});

// 16.2.7 Menambahkan Left Sidebar ke antarmuka utama
ui.root.insert(0, leftPanel);


// ---------------------------------------------------------------------
// 16.3 Right Sidebar
// ---------------------------------------------------------------------

// 16.3.1 Membuat panel utama
var rightPanel = ui.Panel({
  layout: ui.Panel.Layout.flow('vertical'),
  style: {width: '300px', padding: '12px', backgroundColor: 'white'}
});

// 16.3.2 Menambahkan judul dan informasi model
rightPanel.add(ui.Label('RF Model Performance', {
  fontWeight: 'bold', fontSize: '17px', margin: '0 0 2px 0'
}));
rightPanel.add(ui.Label(
  'Satellite Embedding V1 + GEDI L4B | 2020',
  {fontSize: '11px', color: '#666', margin: '0 0 2px 0'}
));
rightPanel.add(ui.Label(
  'Random Forest Regression | 70% Training - 30% Testing',
  {fontSize: '11px', color: '#666', margin: '0 0 6px 0'}
));

// 16.3.3 Menampilkan statistik hasil estimasi AGBD
// Membuat label statistik
rightPanel.add(ui.Label('ABGD Estimation',
              {fontWeight: 'bold', fontSize: '14px', margin: '4px 0 4px 0', color: '#222'}));
var cMean   = ui.Label('Mean      : computing...', {fontSize: '12px', margin: '2px 0'});
var cMedian = ui.Label('Median    : computing...', {fontSize: '12px', margin: '2px 0'});
var cStd    = ui.Label('Std Dev   : computing...', {fontSize: '12px', margin: '2px 0'});
var cMin    = ui.Label('Min       : computing...', {fontSize: '12px', margin: '2px 0'});
var cMax    = ui.Label('Max       : computing...', {fontSize: '12px', margin: '2px 0'});
rightPanel.add(cMean);
rightPanel.add(cMedian);
rightPanel.add(cStd);
rightPanel.add(cMin);
rightPanel.add(cMax);

// Mengisi label dengan hasil statistik
agbd_stats.evaluate(function(s) {
  if (!s) return;
  cMean.setValue('Mean     : ' + s['AGBD_Prediction_mean'].toFixed(2) + ' Mg/ha');
  cMedian.setValue('Median : ' + s['AGBD_Prediction_median'].toFixed(2) + ' Mg/ha');
  cStd.setValue('Std Dev   : ' + s['AGBD_Prediction_stdDev'].toFixed(2) + ' Mg/ha');
  cMin.setValue('Min       : ' + s['AGBD_Prediction_min'].toFixed(2) + ' Mg/ha');
  cMax.setValue('Max       : ' + s['AGBD_Prediction_max'].toFixed(2) + ' Mg/ha');
});

// 16.3.4 Menampilkan metrik evaluasi model
// Menyiapkan judul dan style
rightPanel.add(ui.Label('Model Evaluation', {
  fontWeight: 'bold', fontSize: '13px', margin: '4px 0 5px 0'
}));
var metricStyle = {fontSize: '12px', margin: '3px 0'};

// R-squared
var r2Label = ui.Label('R²: Calculating...', metricStyle);
rightPanel.add(r2Label);
R2.evaluate(function(value) {
  r2Label.setValue(
    'R²: ' + (value !== null && value !== undefined ? value.toFixed(4) : 'N/A')
  );
});

// Root Mean Square Error
var rmseLabel = ui.Label('RMSE: Calculating...', metricStyle);
rightPanel.add(rmseLabel);
RMSE.evaluate(function(value) {
  rmseLabel.setValue(
    'RMSE: ' +
    (value !== null && value !== undefined ? value.toFixed(3) + ' Mg/ha' : 'N/A')
  );
});

// Pearson Correlation
var pearsonLabel = ui.Label('Pearson r: Calculating...', metricStyle);
rightPanel.add(pearsonLabel);
correlation.get('correlation').evaluate(function(value) {
  pearsonLabel.setValue(
    'Pearson r: ' +
    (value !== null && value !== undefined ? value.toFixed(4) : 'N/A')
  );
});

// 16.3.5 Menampilkan informasi pelatihan model
// Judul dan style informasi
rightPanel.add(ui.Label('Training Information', {
  fontWeight: 'bold', fontSize: '13px', margin: '4px 0 5px 0'
}));
var infoStyle = {fontSize: '11px', margin: '3px 0'};

// Parameter Random Forest
rightPanel.add(ui.Label('Number of Trees: ' + nTrees, infoStyle));
rightPanel.add(ui.Label('Variables per Split: ' + variablesPerSplit, infoStyle));

// Proporsi training dan testing
rightPanel.add(ui.Label('Training Split: 70%', infoStyle));
rightPanel.add(ui.Label('Testing Split: 30%', infoStyle));

// Jumlah predictor bands
var predictorLabel = ui.Label('Predictor Bands: Calculating...', infoStyle);
rightPanel.add(predictorLabel);
predictor_bands.size().evaluate(function(value) {
  predictorLabel.setValue('Predictor Bands: ' + value);
});

// Jumlah sampel training
var trainingLabel = ui.Label('Training Samples: Calculating...', infoStyle);
rightPanel.add(trainingLabel);
training.size().evaluate(function(value) {
  trainingLabel.setValue('Training Samples: ' + value);
});

// Jumlah sampel testing
var testingLabel = ui.Label('Testing Samples: Calculating...', infoStyle);
rightPanel.add(testingLabel);
testing.size().evaluate(function(value) {
  testingLabel.setValue('Testing Samples: ' + value);
});

// Variabel target dan satuan
rightPanel.add(ui.Label('Target: GEDI L4B AGBD', infoStyle));
rightPanel.add(ui.Label('Unit: Mg/ha', infoStyle));

// 16.3.6 Membuat grafik Observed vs Predicted AGBD
rightPanel.add(ui.Label('Observed vs Predicted AGBD', {
  fontWeight: 'bold', fontSize: '13px', margin: '4px 0 5px 0'
}));

var scatterChart = ui.Chart.feature.byFeature({
  features: testPrediction,
  xProperty: 'AGBD',
  yProperties: ['predicted']
})
.setChartType('ScatterChart')
.setOptions({
  title: 'AGBD Prediction (Test Set)',
  hAxis: {
    title: 'Observed AGBD (Mg/ha)',
    textStyle: {fontSize: 9},
    titleTextStyle: {fontSize: 10}
  },
  vAxis: {
    title: 'Predicted AGBD (Mg/ha)',
    textStyle: {fontSize: 9},
    titleTextStyle: {fontSize: 10}
  },
  legend: {position: 'none'},
  pointSize: 3,
  colors: ['#1a73e8'],
  trendlines: {
    0: {type: 'linear', color: '#e53935', lineWidth: 1.5, opacity: 0.8}
  },
  chartArea: {width: '75%', height: '70%'},
  width: 270,
  height: 230
});
rightPanel.add(scatterChart);

// 16.3.7 Membuat grafik Feature Importance
// Menghitung total importance
var totalImportance = ee.Number(
  importance.values().reduce(ee.Reducer.sum())
);

// Mengubah dictionary menjadi FeatureCollection dan menghitung persentase
var importanceFC = ee.FeatureCollection(
  importance.keys().map(function(key) {
    var rawImportance = ee.Number(importance.get(key));
    var importancePct = rawImportance
      .divide(totalImportance)
      .multiply(100);
    return ee.Feature(null, {
      band: key,
      importance: rawImportance,
      importance_pct: importancePct
    });
  })
);

// Mengurutkan dan mengambil sepuluh predictor tertinggi
var topImportance = importanceFC
  .sort('importance_pct', false)
  .limit(10);

// Membuat grafik batang feature importance
var importanceChart = ui.Chart.feature.byFeature({
  features: topImportance,
  xProperty: 'band',
  yProperties: ['importance_pct']
})
.setChartType('ColumnChart')
.setOptions({
  title: 'Top 10 Predictors',
  hAxis: {
    title: 'Embedding Bands',
    slantedText: true,
    slantedTextAngle: 45,
    textStyle: {fontSize: 9},
    titleTextStyle: {fontSize: 10}
  },
  vAxis: {
    title: 'Relative Importance (%)',
    minValue: 0,
    textStyle: {fontSize: 9},
    titleTextStyle: {fontSize: 10}
  },
  legend: {position: 'none'},
  colors: ['#2878B5'],
  chartArea: {width: '75%', height: '65%'},
  width: 270,
  height: 250
});
rightPanel.add(importanceChart);

// 16.3.8 Menampilkan informasi data
rightPanel.add(ui.Label('Data Information', {
  fontWeight: 'bold', fontSize: '13px', margin: '4px 0 5px 0'
}));
rightPanel.add(ui.Label('Predictor: Google Satellite Embedding V1', infoStyle));
rightPanel.add(ui.Label('Reference: GEDI L4B Gridded AGBD', infoStyle));
rightPanel.add(ui.Label('Forest Mask: MODIS MCD12Q1.061', infoStyle));
rightPanel.add(ui.Label('Reference Year: 2020', infoStyle));
rightPanel.add(ui.Label('Spatial Resolution: ~1,000 m', infoStyle));

// 16.3.9 Menambahkan Right Sidebar ke antarmuka utama
ui.root.add(rightPanel);