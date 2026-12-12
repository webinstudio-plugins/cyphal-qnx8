#include "canard.h"

int main(void)
{
    for (unsigned i = 0; i <= CANARD_MTU_CAN_FD; ++i) {
        const unsigned dlc = canard_len_to_dlc[i];
        if (dlc > 15 || canard_dlc_to_len[dlc] < i) return 1;
        if (dlc > 0 && canard_dlc_to_len[dlc - 1] >= i) return 2;
    }
    return canard_dlc_to_len[15] != 64 || CANARD_VERSION_MAJOR != 5;
}
