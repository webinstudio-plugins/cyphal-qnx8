#include "yyjson.h"

int main(void)
{
    const char data[] = "{\"node\":42}";
    yyjson_doc *doc = yyjson_read(data, sizeof(data) - 1, 0);
    if (!doc) return 1;
    const int fail = yyjson_get_uint(yyjson_obj_get(yyjson_doc_get_root(doc), "node")) != 42;
    yyjson_doc_free(doc);
    return fail;
}
