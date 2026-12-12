#include "xxhash.h"

int main(void)
{
    return XXH3_64bits("", 0) != 0x2d06800538d394c2ULL ||
           XXH3_64bits("abc", 3) != 0x78af5f94892f3950ULL;
}
