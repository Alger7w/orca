"""Root: asks the kernel to give back every read-only program page of a process (MADV_PAGEOUT), as an estimate of dropping start-only pages."""
import ctypes, os, re, struct, sys
pid, exe = int(sys.argv[1]), sys.argv[2]
libc = ctypes.CDLL(None, use_errno=True)
fd = libc.syscall(434, pid, 0)
class V(ctypes.Structure): _fields_ = [('b', ctypes.c_uint64), ('l', ctypes.c_uint64)]
done = 0
for l in open(f'/proc/{pid}/maps'):
    m = re.match(r'(\w+)-(\w+) (r-\S+) \w+ \S+ \d+\s*(.*)', l)
    if m and m[4] == exe:
        a, b = int(m[1], 16), int(m[2], 16); v = V(a, b - a)
        r = libc.syscall(440, fd, ctypes.byref(v), ctypes.c_size_t(1), 21, 0)
        done += r if r > 0 else 0
        if r < 0: print('errno', ctypes.get_errno(), l.strip())
print('asked MB', done / 1048576)
