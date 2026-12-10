"""Regenerate the illustrative hardware-memory figure (requires matplotlib)."""
import os
import tempfile
from pathlib import Path

os.environ.setdefault('MPLCONFIGDIR', str(Path(tempfile.gettempdir()) / 'iaisc2-matplotlib'))

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import xml.etree.ElementTree as ET
plt.rcParams.update({'svg.fonttype':'none','font.family':'DejaVu Sans','font.size':13})
fig,ax=plt.subplots(figsize=(10.5,5.6),layout='constrained')
fig.patch.set_facecolor('#f5f8f6');ax.set_facecolor('#f5f8f6')
labels=['8 active sequences','20 active sequences']
weights=[13.04,13.04];runtime=[2,2];state=[4,10]
ax.barh(labels,weights,color='#17786f',label='Weights: 13.04 GiB',height=.48)
ax.barh(labels,runtime,left=weights,color='#7393ab',label='Shared runtime: 2 GiB',height=.48)
ax.barh(labels,state,left=[15.04,15.04],color='#dfb351',label='Sequence state: 0.5 GiB each',height=.48)
ax.axvline(24,color='#a33d43',lw=2.2,ls='--',label='Available capacity: 24 GiB')
ax.invert_yaxis();ax.set_xlim(0,29);ax.set_xticks([0,5,10,15,20,24,28]);ax.set_xlabel('Estimated resident memory (GiB)',labelpad=12,color='#17333f')
ax.text(19.04+.3,0,'19.04 GiB',va='center',color='#17333f',weight='bold',fontsize=13)
ax.text(25.04+.3,1,'25.04 GiB',va='center',color='#a33d43',weight='bold',fontsize=13)
for i in [0,1]:
 ax.text(6.52,i,'13.04',ha='center',va='center',color='white',weight='bold')
 ax.text(14.04,i,'2',ha='center',va='center',color='#17333f',weight='bold')
 ax.text(15.04+state[i]/2,i,str(state[i]),ha='center',va='center',color='#17333f',weight='bold')
ax.margins(y=.45)
ax.set_title('Weights fit. The full working set may not.',loc='left',pad=30,fontsize=19,weight='bold',color='#17333f')
ax.grid(axis='x',color='#d4dfdc',zorder=0);ax.set_axisbelow(True)
for spine in ax.spines.values():spine.set_visible(False)
ax.tick_params(axis='both',length=0,labelcolor='#17333f')
ax.legend(loc='upper left',bbox_to_anchor=(0,-.28),ncol=2,frameon=False,fontsize=11)
fig.suptitle('Illustrative planning example — not measured performance',x=.02,ha='left',y=1.025,fontsize=12,color='#526b77')
p=Path(__file__).resolve().parents[2] / 'content/figures/1.1.5-2.svg'
fig.savefig(p,format='svg',bbox_inches='tight',metadata={'Title':'Illustrative inference-memory budget','Description':'A hypothetical 24 GiB device has 13.04 GiB weights, 2 GiB shared runtime, and 0.5 GiB per sequence. Eight sequences use 19.04 GiB; twenty sequences use 25.04 GiB.'})
plt.close(fig)
ET.register_namespace('','http://www.w3.org/2000/svg')
root=ET.parse(p).getroot();ns='{http://www.w3.org/2000/svg}'
root.set('role','img');root.set('aria-labelledby','title115b desc115b')
t=ET.Element(ns+'title',{'id':'title115b'});t.text='Illustrative inference-memory budget for eight and twenty active sequences'
d=ET.Element(ns+'desc',{'id':'desc115b'});d.text='Eight active sequences use 19.04 GiB: 13.04 GiB weights, 2 GiB shared runtime and 4 GiB sequence state. Twenty sequences use 25.04 GiB, exceeding the hypothetical 24 GiB capacity by 1.04 GiB. These are illustrative estimates, not measured performance.'
root.insert(0,d);root.insert(0,t)
ET.ElementTree(root).write(p,encoding='utf-8',xml_declaration=True)
print(p)
