#include "o1heap.h"
#include <stdint.h>

int main(void)
{
    static _Alignas(O1HEAP_ALIGNMENT) uint8_t arena[8192];
    O1HeapInstance *h = o1heapInit(arena, sizeof(arena));
    if (!h) return 1;
    void *p = o1heapAllocate(h, 256);
    if (!p || ((uintptr_t)p % O1HEAP_ALIGNMENT) != 0) return 2;
    o1heapFree(h, p);
    return !(o1heapDoInvariantsHold(h) && o1heapGetDiagnostics(h).allocated == 0);
}
