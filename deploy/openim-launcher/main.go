// This launcher reuses the upstream entry points, selected by executable name.
package main

import (
	"fmt"
	"github.com/openimsdk/open-im-server/v3/pkg/common/cmd"
	"github.com/openimsdk/tools/system/program"
	_ "net/http/pprof"
	"os"
	"path/filepath"
)

func main() {
	var err error
	switch filepath.Base(os.Args[0]) {
	case "openim-api":
		err = cmd.NewApiCmd().Exec()
	case "openim-msggateway":
		err = cmd.NewMsgGatewayCmd().Exec()
	case "openim-push":
		err = cmd.NewPushRpcCmd().Exec()
	case "openim-msgtransfer":
		err = cmd.NewMsgTransferCmd().Exec()
	case "openim-crontask":
		err = cmd.NewCronTaskCmd().Exec()
	case "openim-rpc-user":
		err = cmd.NewUserRpcCmd().Exec()
	case "openim-rpc-auth":
		err = cmd.NewAuthRpcCmd().Exec()
	case "openim-rpc-conversation":
		err = cmd.NewConversationRpcCmd().Exec()
	case "openim-rpc-friend":
		err = cmd.NewFriendRpcCmd().Exec()
	case "openim-rpc-group":
		err = cmd.NewGroupRpcCmd().Exec()
	case "openim-rpc-msg":
		err = cmd.NewMsgRpcCmd().Exec()
	case "openim-rpc-third":
		err = cmd.NewThirdRpcCmd().Exec()
	default:
		err = fmt.Errorf("unknown OpenIM service executable: %s", os.Args[0])
	}
	if err != nil {
		program.ExitWithError(err)
	}
}
