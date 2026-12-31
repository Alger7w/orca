import sys,re
def load(p):
    m={};full=set();num=set()
    for l in open(p):
        if l[0]=='M': _,i,n=l.rstrip('\n').split(' ',2); m[i]=n
        elif l[0]=='F':
            a=l.split(); f=m[a[1]]; full.add((f,a[2],a[3],a[5])); num.add((f,a[2],a[3]))
    return full,num
A,B=load(sys.argv[1]),load(sys.argv[2])
init=lambda s:{x for x in s if x[1]=='0'}
print('old',len(A[0]),'new',len(B[0]))
print('same file+place+number',len(A[0]&B[0]),'non-init',len(A[0]&B[0])-len(init(A[0]&B[0])),'of new non-init',len(B[0])-len(init(B[0])), 'old non-init',len(A[0])-len(init(A[0])))
print('same file+number',len(A[1]&B[1]))
P=lambda s:{(x[0],x[2],x[3]) for x in s if x[1]!='0'}
print('non-init same file+kind+place',len(P(A[0])&P(B[0])))
print('init new missing in old',len(init(B[0])-init(A[0])),'of',len(init(B[0])))
