import sys,csv
csv.field_size_limit(10**8)
W,S,E,N=-37.705,-9.305,-37.385,-8.948
out=open(sys.argv[1],'w'); w=csv.writer(out); n=0
r=csv.reader(sys.stdin); hdr=next(r); w.writerow(hdr)
for row in r:
    try: lat=float(row[0]); lon=float(row[1])
    except: continue
    if S<=lat<=N and W<=lon<=E and float(row[3])>=0.65:
        w.writerow(row); n+=1
print('kept',n)
