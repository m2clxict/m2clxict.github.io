def look(f,k=.55,mid=.50,con=.62,black=.055,white=.95,sat=1.27):
    x=np.linspace(0,1,256); y=np.clip((x-black)/(white-black),0,1); c=1/(1+np.exp(-(y-mid)*(4+4*con))); c=(c-c[0])/(c[-1]-c[0]); M=np.zeros((1,256,3),np.uint8)
    M[0,:,0]=np.clip(v0+(255*(.45*y+.55*c)-v0)*k,0,255); M[0,:,1]=np.clip(128+(v0-128)*(1+(sat-1)*k)+.6*k,0,255); M[0,:,2]=np.clip(128+(v0-128)*(1+(sat-1)*k)+1.2*k,0,255); return cv2.cvtColor(cv2.LUT(cv2.cvtColor(f,cv2.COLOR_BGR2LAB),M),cv2.COLOR_LAB2BGR)
