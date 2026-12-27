"""Prepare 10 km EPSG:26986 square. Run from project root."""
from pathlib import Path
import rasterio as rio, shapefile, json, numpy as np, subprocess, zipfile, os
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_bounds
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
out=Path("public/wachusett")
cache=Path(os.getenv("CACHE",".cache")).resolve()
for p in [out,cache]:p.mkdir(parents=True,exist_ok=True)
def get(url):
    path=cache/url.split('/')[-1]
    if not path.exists():
        tmp=path.with_suffix('.tmp')
        subprocess.run(['curl','-fsSL','--retry','3',url,'-o',str(tmp)],check=True)
        tmp.rename(path)
    return path
box=(176000,898500,186000,908500)
index=get("https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/images/coq2021_15cm_jp2/COQ2021INDEX_POLY.zip")
urls=[r.record[2] for r in shapefile.Reader(str(index)).iterShapeRecords(bbox=box)]
def warp(src,dest):
    reproject(rio.band(src,list(range(1,len(dest)+1))),dest,dst_transform=from_bounds(*box,*dest.shape[1:]),dst_crs='EPSG:26986',init_dest_nodata=False,resampling=Resampling.bilinear,num_threads=3)
dem='https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n43w072/USGS_13_n43w072.tif'
h=np.zeros((1,1025,1025),dtype='<f4')
with rio.open('/vsicurl/'+dem) as src: warp(src,h)
print(h.min(),h.max(),np.bincount((h*10).astype(int).flatten()).argmax()/10,flush=True)
assert h.min()>20
h.tofile(out/'height.bin')
rgb=np.zeros((3,10240,10240),np.uint8)
with ThreadPoolExecutor(3) as pool,rio.Env(GDAL_NUM_THREADS='3',GDAL_CACHEMAX=250000000):
    for i,path in enumerate(pool.map(get,urls)):
        print(i,len(urls),path,flush=True)
        jp=next(n for n in zipfile.ZipFile(path).namelist() if n.lower().endswith('.jp2'))
        with rio.open('/vsizip/'+str(path)+'/'+jp) as src:warp(src,rgb)
im=Image.fromarray(rgb.transpose(1,2,0))
im.resize((2048,2048)).save(out/'overview.jpg',quality=89)
for x in range(10):
    for y in range(10):im.crop((x*1024,y*1024,x*1024+1024,y*1024+1024)).save(out/f'{x}-{y}.jpg',quality=88)
(out/'manifest.json').write_text(json.dumps(dict(bounds=box,crs="EPSG:26986",vertical="NAVD88 metres",format="1025 x 1025 Float32 LE north first, 10 x 10 JPEG km tiles",credit="MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS • 2021 aerial photography | USGS 3DEP",sources=[dem,*urls]),indent=2))
